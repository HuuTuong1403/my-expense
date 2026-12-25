import { timingSafeEqual } from "node:crypto";
import { toVnDateKey } from "@/lib/date-range";
import { purgeDeletedQuietly } from "@/lib/deleted-transactions";
import { connectDB } from "@/lib/mongodb";
import { runDueRules } from "@/lib/recurring-runner";

export const maxDuration = 60;

// Leaves time to finish the transaction in progress before the platform limit.
const RUN_BUDGET_MS = 50_000;

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return false;
  }
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Daily catch-up for people who have not opened the app (see vercel.json). */
export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const deadline = Date.now() + RUN_BUDGET_MS;
  await connectDB();
  const summary = await runDueRules({ today: toVnDateKey(new Date()), deadline });
  await purgeDeletedQuietly({ deadline });
  return Response.json(summary);
}
