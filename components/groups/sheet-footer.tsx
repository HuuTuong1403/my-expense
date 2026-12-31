import type { GroupTotals, MemberTotal } from "@/lib/group-split";
import { signedMoney } from "@/lib/sheet-cells";
import { cn } from "@/lib/utils";
import type { GroupMemberClient } from "@/types";

interface SheetFooterProps {
  totals: GroupTotals;
  members: GroupMemberClient[];
  fundEnabled: boolean;
  wide: boolean;
  /** The table ends with a column of delete buttons. */
  hasActions: boolean;
}

interface Line {
  label: string;
  sum: number | null;
  value: keyof MemberTotal;
}

/** The totals, stuck to the bottom of the scrolling table. */
export function SheetFooter({ totals, members, fundEnabled, wide, hasActions }: SheetFooterProps) {
  const lines: Line[] = [
    { label: "Tổng cộng", sum: totals.amount, value: "spent" },
    ...(fundEnabled
      ? [{ label: "Đã góp quỹ", sum: totals.contributed, value: "contributed" } as const]
      : []),
    { label: "Đã trả", sum: totals.paid, value: "paid" },
    { label: "Cần bù thêm", sum: null, value: "due" },
  ];
  // "Người chi" and "Ngày" come after the amount on phones and have no total.
  const blanks = wide ? 0 : 2;
  const columns = (wide ? 5 : 3) + blanks + members.length + (hasActions ? 1 : 0);
  const cell = cn("border-r border-b p-0 px-2.5 last:border-r-0", wide ? "h-10" : "h-[38px]");

  return (
    <tfoot className="sticky bottom-0 z-20">
      {totals.skipped > 0 ? (
        <tr>
          <td colSpan={columns} className="border-t border-b bg-warning-soft p-0 text-warning">
            <div className="sticky left-0 w-max max-w-full px-3 py-1.5 font-medium">
              {totals.skipped} dòng chưa hợp lệ, chưa tính vào tổng
            </div>
          </td>
        </tr>
      ) : null}
      {lines.map(({ label, sum, value }, at) => {
        const last = value === "due";
        const look = cn(
          cell,
          last ? "border-b-0 bg-primary-soft" : "bg-muted",
          at === 0 && totals.skipped === 0 && "border-t",
          wide && "text-[0.9375rem] font-semibold",
        );
        return (
          <tr key={value}>
            <th
              scope="row"
              colSpan={wide ? 4 : 2}
              className={cn(
                look,
                "sticky left-0 z-10 text-left",
                !wide && "font-medium",
                last ? "text-primary-soft-foreground" : !wide && "text-muted-foreground",
              )}
            >
              {label}
            </th>
            <td className={cn(look, "text-right")}>{sum === null ? "" : signedMoney(sum)}</td>
            {Array.from({ length: blanks }, (_, blank) => (
              <td key={blank} className={look} />
            ))}
            {members.map(({ id }) => {
              const amount = totals.members[id][value];
              return (
                <td
                  key={id}
                  className={cn(
                    look,
                    "text-right",
                    last && amount > 0 && "text-expense",
                    last && amount < 0 && "text-income",
                  )}
                >
                  {signedMoney(amount)}
                </td>
              );
            })}
            {hasActions ? <td className={look} /> : null}
          </tr>
        );
      })}
    </tfoot>
  );
}
