import mongoose from "mongoose";
import { afterAll, expect, inject, it } from "vitest";
import { connectDB } from "@/lib/mongodb";

afterAll(() => mongoose.disconnect());

it("connects again after a failed connection", async () => {
  // Nothing listens on this port.
  process.env.MONGODB_URI = "mongodb://127.0.0.1:1/x?serverSelectionTimeoutMS=300";
  const failed = await Promise.allSettled([connectDB(), connectDB()]);
  expect(failed.map((result) => result.status)).toEqual(["rejected", "rejected"]);

  process.env.MONGODB_URI = inject("mongoUri");
  // One connection for everybody who asks meanwhile, and for those after.
  const [first, second] = await Promise.all([connectDB(), connectDB()]);
  expect(first).toBe(second);
  expect(mongoose.connection.readyState).toBe(1);
  expect(await connectDB()).toBe(first);
});
