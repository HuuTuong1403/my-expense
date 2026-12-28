import { isCronAuthorized } from "@/lib/cron-auth";
import { toVnDateKey } from "@/lib/date-range";
import { connectDB } from "@/lib/mongodb";
import { sendPush, vapidConfig } from "@/lib/push";
import { sendReminders } from "@/lib/reminder-runner";

export const maxDuration = 60;

// No new users after this. The budget plus the 10 s limit on a send must stay
// clearly below maxDuration, leaving room for the database work around it.
const RUN_BUDGET_MS = 40_000;

/** Morning reminders for periods waiting for confirmation (see vercel.json). */
export async function GET(request: Request) {
  if (!isCronAuthorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Without keys nothing can be sent, so nothing may be logged as sent either.
  if (!vapidConfig()) {
    return Response.json({ sent: 0, removed: 0, failed: 0 });
  }
  const deadline = Date.now() + RUN_BUDGET_MS;
  await connectDB();
  const summary = await sendReminders({
    today: toVnDateKey(new Date()),
    deadline,
    send: sendPush,
  });
  return Response.json(summary);
}
