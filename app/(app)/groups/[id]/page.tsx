import { GroupMissing, GroupPage } from "@/components/groups/group-page";
import { isObjectId } from "@/lib/group-access";

export default async function Page({ params }: PageProps<"/groups/[id]">) {
  const { id } = await params;
  return isObjectId(id) ? <GroupPage key={id} id={id} /> : <GroupMissing />;
}
