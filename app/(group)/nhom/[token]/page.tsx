import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { GroupLinkPage } from "@/components/groups/group-link-page";
import { findOwnGroupId } from "@/lib/group-link";

// The link is the key to the group: nothing about the group may show in a link
// preview, and the address must not leave the app. next.config.ts sends the
// same rules as headers.
export const metadata: Metadata = {
  title: "Chi tiêu nhóm",
  description: "Cùng ghi một bảng chi tiêu, app tự chia tiền và tính ai phải trả ai.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function Page({ params }: PageProps<"/nhom/[token]">) {
  const { token } = await params;
  const userId = (await auth())?.user?.id;
  const ownGroupId = userId ? await findOwnGroupId(token, userId) : null;
  if (ownGroupId) redirect(`/groups/${ownGroupId}`);

  return <GroupLinkPage key={token} token={token} signedIn={Boolean(userId)} />;
}
