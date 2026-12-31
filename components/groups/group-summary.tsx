import { useMemo } from "react";
import { formatVnd } from "@/lib/format";
import { groupTotals } from "@/lib/group-split";
import type { GroupSheet } from "@/types";

/** "4 người · Quỹ 2.000.000 ₫, còn 200.000 ₫" */
export function GroupSummary({ sheet }: { sheet: GroupSheet }) {
  const { members, rows, fundEnabled, fundPerPerson } = sheet;
  const totals = useMemo(
    () =>
      groupTotals(rows, members.map((member) => member.id), {
        enabled: fundEnabled,
        perPerson: fundPerPerson,
      }),
    [rows, members, fundEnabled, fundPerPerson],
  );
  const left = `${totals.fundLeft < 0 ? "đang âm" : "còn"} ${formatVnd(Math.abs(totals.fundLeft))}`;
  return (
    <>
      {members.length} người
      {fundEnabled ? ` · Quỹ ${formatVnd(totals.contributed)}, ${left}` : ""}
    </>
  );
}
