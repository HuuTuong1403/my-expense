import mongoose from "mongoose";
import { applyBalanceDelta, withMongoTransaction } from "@/lib/balance";
import { dueDates, nextAfter, occurredAtOf } from "@/lib/recurrence";
import { Category } from "@/models/category";
import { RecurringRule, type IRecurringRule } from "@/models/recurring-rule";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";
import type { RecurringIssue, RecurringMode } from "@/types";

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
 *
 * Returns the rule as stored now: the caller's copy may predate an edit. An
 * edit landing between the read and the write aborts the transaction, which
 * then retries with the new values.
 */
async function claimOccurrence(
  rule: Pick<RuleDoc, "_id" | "userId">,
  date: string,
  session: mongoose.ClientSession,
  mode?: RecurringMode,
): Promise<RuleDoc | null> {
  const pending = {
    _id: rule._id,
    userId: rule.userId,
    status: "active" as const,
    nextDate: date,
    ...(mode ? { mode } : {}),
  };
  const current = (await RecurringRule.findOne(pending)
    .session(session)
    .lean()) as unknown as RuleDoc | null;
  if (!current) {
    return null;
  }
  const claimed = await RecurringRule.updateOne(
    pending,
    { $set: { nextDate: nextAfter(current.startDate, current.frequency, date) } },
    { session },
  );
  return claimed.matchedCount > 0 ? current : null;
}

/** Pass `mode` to record only while the rule still has that mode. */
export async function recordOccurrence(
  { _id, userId }: Pick<RuleDoc, "_id" | "userId">,
  date: string,
  options: { amount?: number; occurredAt?: Date; mode?: RecurringMode } = {},
): Promise<RecordResult> {
  return withMongoTransaction<RecordResult>(async (session) => {
    const rule = await claimOccurrence({ _id, userId }, date, session, options.mode);
    if (!rule) {
      return "already-done";
    }
    const amount = options.amount ?? rule.amount;
    await Transaction.create(
      [
        {
          userId: rule.userId,
          type: rule.type,
          amount,
          walletId: rule.walletId,
          categoryId: rule.categoryId,
          occurredAt: options.occurredAt ?? occurredAtOf(date),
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
  rule: Pick<RuleDoc, "_id" | "userId">,
  date: string,
): Promise<"skipped" | "already-done"> {
  return withMongoTransaction(async (session) =>
    (await claimOccurrence(rule, date, session)) ? "skipped" : "already-done",
  );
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
          {
            _id: rule._id,
            status: "active",
            nextDate: rule.nextDate,
            // Not when an edit has just replaced what was broken.
            type: rule.type,
            walletId: rule.walletId,
            categoryId: rule.categoryId,
          },
          { $set: { status: "paused", issue } },
        );
        summary.paused += paused.modifiedCount;
        continue;
      }
      for (const date of dueDates(rule, today)) {
        if (Date.now() >= deadline) {
          break;
        }
        if ((await recordOccurrence(rule, date, { mode: "auto" })) === "already-done") {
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
