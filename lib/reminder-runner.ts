import type mongoose from "mongoose";
import { endDateOf, periodDate } from "@/lib/installment";
import { isDuplicateKeyError } from "@/lib/mongo-errors";
import type { PushTarget, SendResult } from "@/lib/push";
import {
  buildMessage,
  dateReminder,
  debtReminderBody,
  reminderDates,
  reminderFor,
  type PushMessage,
  type ReminderItem,
} from "@/lib/reminders";
import { Debt } from "@/models/debt";
import { Installment } from "@/models/installment";
import { PushSubscription } from "@/models/push-subscription";
import { RecurringRule } from "@/models/recurring-rule";
import { ReminderLog } from "@/models/reminder-log";

const BATCH_SIZE = 10;

type Send = (target: PushTarget, message: PushMessage) => Promise<SendResult>;

/** `sent`, `removed` and `failed` count devices. */
interface Summary {
  sent: number;
  removed: number;
  failed: number;
}

/**
 * Sends each user with a device one notification about the periods waiting for
 * confirmation. Stops taking new users at `deadline`.
 */
export async function sendReminders({
  today,
  deadline,
  send,
}: {
  today: string;
  deadline: number;
  send: Send;
}): Promise<Summary> {
  const summary: Summary = { sent: 0, removed: 0, failed: 0 };
  const userIds = (await PushSubscription.distinct("userId")).map(String);
  let start = 0;
  for (; start < userIds.length && Date.now() < deadline; start += BATCH_SIZE) {
    await Promise.all(
      userIds.slice(start, start + BATCH_SIZE).map(async (userId) => {
        try {
          await remindUser(userId, { today, deadline, send }, summary);
        } catch (error) {
          console.error("[reminders]", userId, error);
        }
      }),
    );
  }
  if (start < userIds.length) {
    console.warn("[reminders] out of time, users left:", userIds.length - start);
  }
  return summary;
}

async function remindUser(
  userId: string,
  { today, deadline, send }: { today: string; deadline: number; send: Send },
  summary: Summary,
): Promise<void> {
  if (Date.now() >= deadline) {
    return;
  }
  // Devices first: a reminder logged with nowhere to send it would be lost.
  const devices = await PushSubscription.find({ userId }).lean();
  if (devices.length === 0) {
    return;
  }
  const items: ReminderItem[] = [];
  for (const item of await waitingItems(userId, today)) {
    // The items already claimed are logged as sent, so they must still go out.
    try {
      if (await claim(item)) {
        items.push(item);
      }
    } catch (error) {
      console.error("[reminders] claim failed", userId, error);
    }
  }
  if (items.length === 0) {
    return;
  }

  const message = buildMessage(items);
  const results = await Promise.allSettled(
    devices.map(async ({ endpoint, keys }) =>
      send({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }, message),
    ),
  );
  const gone: mongoose.Types.ObjectId[] = [];
  results.forEach((result, index) => {
    const outcome = result.status === "fulfilled" ? result.value : "failed";
    if (outcome === "gone") {
      gone.push(devices[index]._id);
    } else {
      summary[outcome] += 1;
    }
  });
  if (gone.length > 0) {
    const { deletedCount } = await PushSubscription.deleteMany({ _id: { $in: gone }, userId });
    summary.removed += deletedCount;
  }
}

/** Installments first, then recurring rules that wait for confirmation, then debts. */
async function waitingItems(userId: string, today: string): Promise<ReminderItem[]> {
  const [plans, rules, debts] = await Promise.all([
    Installment.find({ userId, status: "active" }).sort({ createdAt: 1, _id: 1 }).lean(),
    RecurringRule.find({ userId, status: "active", mode: "confirm", nextDate: { $lte: today } })
      .sort({ createdAt: 1, _id: 1 })
      .lean(),
    Debt.find({ userId, status: "active", dueDate: { $in: reminderDates(today) } })
      .sort({ createdAt: 1, _id: 1 })
      .lean(),
  ]);
  const items: ReminderItem[] = [];

  for (const { _id, name, startDate, months, paidCount } of plans) {
    const reminder = reminderFor(
      {
        startDate,
        frequency: "month",
        firstPending: periodDate(startDate, paidCount + 1),
        lastDate: endDateOf(startDate, months),
      },
      today,
    );
    if (!reminder) {
      continue;
    }
    // Older periods may still be unpaid, so the label follows the date.
    let number = paidCount + 1;
    while (periodDate(startDate, number) < reminder.period) {
      number += 1;
    }
    items.push({
      source: "installment",
      id: String(_id),
      name,
      ...reminder,
      label: `kỳ ${number}/${months}`,
    });
  }

  for (const { _id, name, startDate, frequency, nextDate } of rules) {
    const reminder = reminderFor({ startDate, frequency, firstPending: nextDate }, today);
    if (reminder) {
      items.push({ source: "recurring", id: String(_id), name, ...reminder });
    }
  }

  for (const { _id, direction, person, dueDate } of debts) {
    const reminder = dueDate ? dateReminder(dueDate, today) : null;
    if (reminder) {
      items.push({
        source: "debt",
        id: String(_id),
        name: person,
        ...reminder,
        body: debtReminderBody(direction, person, reminder.kind),
      });
    }
  }
  return items;
}

/** False when this reminder was already taken, here or by an overlapping run. */
async function claim({ id, period, kind }: ReminderItem): Promise<boolean> {
  try {
    await ReminderLog.create({ sourceId: id, period, kind });
    return true;
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return false;
    }
    throw error;
  }
}
