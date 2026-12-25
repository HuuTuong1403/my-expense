import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/recurring/route";
import { Transaction } from "@/models/transaction";
import { createRule, seed, startDb, stopDb } from "./setup";

const secret = "test-only-secret-1234";

function call(authorization?: string) {
  return GET(
    new Request("http://localhost/api/cron/recurring", {
      headers: authorization ? { authorization } : {},
    }),
  );
}

beforeAll(async () => {
  await startDb();
  await createRule(await seed(), { startDate: "2020-01-01", nextDate: "2020-01-01", frequency: "year" });
  await createRule(await seed(), { startDate: "2020-01-01", nextDate: "2020-01-01", frequency: "year" });
});
afterAll(stopDb);
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/cron/recurring", () => {
  it("401 without CRON_SECRET configured", async () => {
    vi.stubEnv("CRON_SECRET", undefined);
    expect((await call()).status).toBe(401);
    expect((await call("Bearer undefined")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
  });

  it("401 with a wrong secret, recording nothing", async () => {
    vi.stubEnv("CRON_SECRET", secret);
    expect((await call("Bearer nope")).status).toBe(401);
    expect((await call()).status).toBe(401);
    expect(await Transaction.countDocuments()).toBe(0);
  });

  it("runs for every user with the right secret, once", async () => {
    vi.stubEnv("CRON_SECRET", secret);
    const response = await call(`Bearer ${secret}`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(Object.keys(body).sort()).toEqual(["created", "failed", "paused"]);
    expect(await Transaction.distinct("userId")).toHaveLength(2);
    expect(body.created).toBe(await Transaction.countDocuments());

    expect(await (await call(`Bearer ${secret}`)).json()).toEqual({
      created: 0,
      paused: 0,
      failed: 0,
    });
  });
});
