import mongoose from "mongoose";
import { applyBalanceDelta, withMongoTransaction } from "@/lib/balance";
import { dueDates, nextAfter, occurredAtOf } from "@/lib/recurrence";
import { Category } from "@/models/category";
import { RecurringRule, type IRecurringRule } from "@/models/recurring-rule";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";
import type { RecurringIssue } from "@/types";

export type RuleDoc = IRecurringRule & { _id: mongoose.Types.ObjectId };
export type RecordResult = "created" | "already-done";

export interface RunSummary {
  created: number;
  paused: number;
  failed: number;
}

/** What stops the rule from being recorded, or null when it is fine. */
export async function findRuleIssue(rule: RuleDoc): Promise<RecurringIssue> {
  const [wallet, category] = await Promise.all([
    Wallet.exists({ _id: rule.walletId, userId: rule.userId, isArchived: false }),
    Category.exists({ _id: rule.categoryId, userId: rule.userId, kind: rule.type }),
  ]);
  if (!wallet) {
    return "wallet";
  }
  return category ? null : "category";
}

/**
 * Moves the rule past `date` only if that period is still pending. Whoever
 * matches owns the period, so parallel runs cannot handle it twice.
 */
async function claimOccurrence(
  rule: RuleDoc,
  date: string,
  session?: mongoose.ClientSession,
): Promise<boolean> {
  const claimed = await RecurringRule.updateOne(
    { _id: rule._id, userId: rule.userId, status: "active", nextDate: date },
    { $set: { nextDate: nextAfter(rule.startDate, rule.frequency, date) } },
    { session },
  );
  return claimed.matchedCount > 0;
}

export async function recordOccurrence(
  rule: RuleDoc,
  date: string,
  overrides: { amount?: number; occurredAt?: Date } = {},
): Promise<RecordResult> {
  const amount = overrides.amount ?? rule.amount;
  return withMongoTransaction<RecordResult>(async (session) => {
    if (!(await claimOccurrence(rule, date, session))) {
      return "already-done";
    }
    await Transaction.create(
      [
        {
          userId: rule.userId,
          type: rule.type,
          amount,
          walletId: rule.walletId,
          categoryId: rule.categoryId,
          occurredAt: overrides.occurredAt ?? occurredAtOf(date),
          note: rule.name,
          recurringId: rule._id,
          recurringDate: date,
        },
      ],
      { session },
    );
    await applyBalanceDelta(
      session,
      String(rule.userId),
      { type: rule.type, amount, walletId: String(rule.walletId) },
      1,
    );
    return "created";
  });
}

export async function skipOccurrence(
  rule: RuleDoc,
  date: string,
): Promise<"skipped" | "already-done"> {
  return (await claimOccurrence(rule, date)) ? "skipped" : "already-done";
}

/**
 * Records every due period of automatic rules, for one user (app opened) or
 * for everyone (cron). Safe to run concurrently and to stop at any point:
 * whatever is left stays due for the next run.
 */
export async function runDueRules(options: {
  userId?: string;
  today: string;
  deadline: number;
}): Promise<RunSummary> {
  const { userId, today, deadline } = options;
  const summary: RunSummary = { created: 0, paused: 0, failed: 0 };
  const rules = (await RecurringRule.find({
    ...(userId ? { userId } : {}),
    status: "active",
    mode: "auto",
    nextDate: { $lte: today },
  })
    .sort({ nextDate: 1 })
    .lean()) as unknown as RuleDoc[];

  for (const rule of rules) {
    if (Date.now() >= deadline) {
      break;
    }
    try {
      const issue = await findRuleIssue(rule);
      if (issue) {
        const paused = await RecurringRule.updateOne(
          { _id: rule._id, status: "active", nextDate: rule.nextDate },
          { $set: { status: "paused", issue } },
        );
        summary.paused += paused.modifiedCount;
        continue;
      }
      for (const date of dueDates(rule, today)) {
        if (Date.now() >= deadline) {
          break;
        }
        if ((await recordOccurrence(rule, date)) === "already-done") {
          break;
        }
        summary.created += 1;
      }
    } catch (error) {
      summary.failed += 1;
      console.error("[recurring]", String(rule._id), error);
    }
  }
  return summary;
}
