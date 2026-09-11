import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";

export async function requireUserId(): Promise<string> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    throw new Error("UNAUTHORIZED");
  }
  await connectDB();
  return userId;
}

export function fail(error: string): { success: false; error: string } {
  return { success: false, error };
}

export function ok(): { success: true };
export function ok<T>(data: T): { success: true; data: T };
export function ok<T>(data?: T): { success: true; data?: T } {
  if (data === undefined) {
    return { success: true };
  }
  return { success: true, data };
}
