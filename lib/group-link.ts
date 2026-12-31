import { resolveGroupAccess } from "@/lib/group-access";
import { connectDB } from "@/lib/mongodb";

/**
 * The group behind a link when it is the user's own, otherwise null. Also null
 * when the database fails: the page then opens and offers to try again itself.
 */
export async function findOwnGroupId(token: string, userId: string): Promise<string | null> {
  try {
    await connectDB();
    const access = await resolveGroupAccess({ token }, { userId, deviceHash: null });
    return access?.role === "owner" ? String(access.group._id) : null;
  } catch (error) {
    // Only the name: a message may quote the query, and with it the link.
    console.error("[groups] link not checked", error instanceof Error ? error.name : "unknown");
    return null;
  }
}
