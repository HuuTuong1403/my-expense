import { Eye, User } from "lucide-react";
import { MemberAvatar } from "@/components/groups/member-avatar";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import type { OtherPerson } from "@/lib/group-live";
import { cn } from "@/lib/utils";
import type { GroupSheet } from "@/types";

const MAX_CIRCLES = 5;

export interface GroupCompany {
  others: OtherPerson[];
  guests: number;
}

interface GroupViewersProps {
  sheet: GroupSheet;
  /** null while it is not known who is there. */
  company: GroupCompany | null;
}

/** How many have the link open, and who they are on a press. */
export function GroupViewers({ sheet, company }: GroupViewersProps) {
  if (!company) return null;
  const { others, guests } = company;
  const ownName = sheet.role !== "reader";
  const people = sheet.members.flatMap((member, index) => {
    const own = ownName && member.id === sheet.memberId;
    const other = others.find((person) => person.memberId === member.id);
    return own || other ? [{ ...member, index, own, editing: Boolean(other?.at) }] : [];
  });
  const total = others.length + guests + 1;
  const anyGuest = guests > 0 || !ownName;
  // The last circle is a number when there are too many.
  const room = MAX_CIRCLES - (anyGuest ? 1 : 0);
  const shown = people.length > room ? room - 1 : room;
  // On a phone the name of the group needs the room: only one, best someone typing.
  const onPhone = (people.find(({ editing }) => editing) ?? people.find(({ own }) => !own))?.id;

  const names = [
    ...people.map(({ name, own }) => (own ? `${name} (bạn)` : name)),
    ...(ownName ? [] : ["Khách (bạn)"]),
    ...(guests > 0 ? [`${guests} khách`] : []),
  ].join(", ");

  return (
    <Popover>
      <PopoverTrigger
        aria-label={`${total} người đang xem: ${names}`}
        title={names}
        className="-my-2.5 flex h-11 min-w-11 shrink-0 touch-manipulation items-center justify-center gap-1 rounded-md px-1 text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {people.map(({ id, name, index }, position) => (
          <MemberAvatar
            key={id}
            name={name}
            index={index}
            size={28}
            className={cn(
              id === onPhone ? "flex" : "hidden",
              position < shown ? "lg:flex" : "lg:hidden",
            )}
          />
        ))}
        {people.length > shown ? (
          <span className="hidden size-7 items-center justify-center rounded-full bg-muted text-[0.6875rem] font-semibold lg:flex">
            +{people.length - shown}
          </span>
        ) : null}
        {anyGuest ? <GuestCircle className="hidden lg:flex" /> : null}
        <Eye aria-hidden className="ml-0.5 size-4 lg:hidden" />
        <span className="text-[0.8125rem] font-medium tabular-nums lg:hidden">{total}</span>
        <span className="ml-1 hidden text-[0.8125rem] font-medium lg:inline">
          {total} người đang xem
        </span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 max-w-[calc(100vw-2rem)] p-3">
        <PopoverTitle>Đang xem ({total})</PopoverTitle>
        <ul className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto">
          {people.map(({ id, name, index, own, editing }) => (
            <li key={id} className="flex items-center gap-2.5">
              <MemberAvatar name={name} index={index} size={28} />
              <span className="min-w-0 truncate font-medium">
                {name}
                {own ? " (bạn)" : null}
              </span>
              {editing ? (
                <span className="ml-auto shrink-0 text-[0.8125rem] text-muted-foreground">
                  đang sửa
                </span>
              ) : null}
            </li>
          ))}
          {ownName ? null : <GuestLine text="Khách (bạn)" />}
          {guests > 0 ? <GuestLine text={`${guests} khách`} /> : null}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/** Someone who only reads, or has not picked a name yet. */
function GuestLine({ text }: { text: string }) {
  return (
    <li className="flex items-center gap-2.5">
      <GuestCircle className="flex" />
      <span className="font-medium">{text}</span>
    </li>
  );
}

function GuestCircle({ className }: { className: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground",
        className,
      )}
    >
      <User className="size-4" />
    </span>
  );
}
