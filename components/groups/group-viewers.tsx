import { MemberAvatar } from "@/components/groups/member-avatar";
import { cn } from "@/lib/utils";
import type { GroupMemberClient } from "@/types";

// On a phone the name of the group needs the room.
const MAX_COMPACT = 2;
const MAX_WIDE = 5;

interface GroupViewersProps {
  members: GroupMemberClient[];
  /** Ids of the people who have the sheet open. */
  viewing: string[];
  ownId?: string | null;
  /** Also says how many there are, on wide screens. */
  counted?: boolean;
}

/** Who has the sheet open: initials in the colours of the table's marks. */
export function GroupViewers({ members, viewing, ownId, counted }: GroupViewersProps) {
  const people = members.flatMap((member, index) =>
    viewing.includes(member.id) ? [{ ...member, index }] : [],
  );
  if (people.length === 0) return null;
  const names = people.map(({ id, name }) => (id === ownId ? `${name} (bạn)` : name)).join(", ");
  // The last circle is a number when there are too many.
  const room = (max: number) => (people.length > max ? max - 1 : max);

  return (
    <div className="flex shrink-0 items-center gap-1" title={names}>
      <span className="sr-only">Đang xem: {names}</span>
      {people.slice(0, room(MAX_WIDE)).map(({ id, name, index }, position) => (
        <MemberAvatar
          key={id}
          name={name}
          index={index}
          size={28}
          className={cn("lg:size-8!", position >= room(MAX_COMPACT) && "hidden lg:flex")}
        />
      ))}
      <More count={people.length - room(MAX_COMPACT)} className="flex lg:hidden" />
      <More count={people.length - room(MAX_WIDE)} className="hidden lg:flex" />
      {counted ? (
        <span
          aria-hidden
          className="ml-1.5 hidden text-[0.8125rem] font-medium text-muted-foreground lg:inline"
        >
          {people.length} người đang xem
        </span>
      ) : null}
    </div>
  );
}

function More({ count, className }: { count: number; className: string }) {
  if (count <= 0) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[0.6875rem] font-semibold text-muted-foreground lg:size-8",
        className,
      )}
    >
      +{count}
    </span>
  );
}
