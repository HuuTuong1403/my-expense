import { ArrowRight, PiggyBank, TriangleAlert } from "lucide-react";
import { MemberAvatar } from "@/components/groups/member-avatar";
import { SectionTitle } from "@/components/section-title";
import { Card } from "@/components/ui/card";
import { formatAmountText } from "@/lib/amount-expression";
import { FUND, settle, type Fund, type GroupTotals } from "@/lib/group-split";
import { cn } from "@/lib/utils";
import type { GroupMemberClient } from "@/types";

interface SettlementListProps {
  totals: GroupTotals;
  members: GroupMemberClient[];
  fund: Fund;
  /** Phone: a page of its own, with the totals the table would show beside it. */
  compact: boolean;
}

const money = (amount: number) => `${formatAmountText(amount)}\u00a0₫`;

export function SettlementList({ totals, members, fund, compact }: SettlementListProps) {
  const memberIds = members.map((member) => member.id);
  const payments = settle(totals, memberIds, fund);
  const overdrawn = fund.enabled && totals.fundLeft < 0;
  const nameOf = (id: string) => members.find((member) => member.id === id)?.name ?? "";

  function side(id: string) {
    return id === FUND ? (
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"
      >
        <PiggyBank className="size-4.5" />
      </span>
    ) : (
      <MemberAvatar name={nameOf(id)} index={memberIds.indexOf(id)} />
    );
  }

  return (
    <div className={cn("grid grid-cols-1", compact ? "gap-4" : "gap-2.5")}>
      {compact ? (
        <Card className="flex-row flex-wrap gap-x-4 gap-y-2 p-3.5">
          <Stat label="Tổng chi" value={money(totals.amount)} />
          {fund.enabled ? (
            <Stat
              label={overdrawn ? "Quỹ đang âm" : "Quỹ đang còn"}
              value={money(totals.fundLeft)}
              className={overdrawn ? "text-expense" : "text-primary"}
            />
          ) : null}
        </Card>
      ) : null}

      <section className="grid grid-cols-1 gap-2">
        <SectionTitle title="Ai trả tiền cho ai" />
        {overdrawn ? (
          <Warning>
            Quỹ đang âm {money(totals.fundLeft)}: chi từ quỹ nhiều hơn số đã góp.
          </Warning>
        ) : null}
        {/* On a wide screen the table just above says so. */}
        {compact && totals.skipped > 0 ? (
          <Warning>{totals.skipped} dòng chưa hợp lệ, chưa tính vào tổng</Warning>
        ) : null}
        {payments.length === 0 ? (
          <Card className="p-4 text-[0.9375rem] text-muted-foreground">Không ai phải trả ai</Card>
        ) : (
          <ul
            className={cn(
              "grid grid-cols-1",
              compact ? "overflow-hidden rounded-xl border bg-card" : "gap-3 lg:grid-cols-2",
            )}
          >
            {payments.map(({ from, to, amount }) => (
              <li
                key={`${from}-${to}`}
                className={cn(
                  "flex min-w-0 items-center gap-2.5 px-4 py-3",
                  !compact && "rounded-xl border bg-card",
                )}
              >
                {side(from)}
                <ArrowRight aria-hidden className="size-4.5 shrink-0 text-muted-foreground" />
                {side(to)}
                <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 text-[0.9375rem] leading-[1.375rem] font-semibold">
                  <span className="min-w-0 break-words">
                    {from === FUND
                      ? `Quỹ hoàn ${nameOf(to)}`
                      : `${nameOf(from)} trả ${to === FUND ? "quỹ" : nameOf(to)}`}
                  </span>
                  <span className="ml-auto text-primary">{money(amount)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {compact && fund.enabled && payments.length > 0 ? (
          <p className="text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
            Thu và hoàn xong thì quỹ về 0 ₫.
          </p>
        ) : null}
      </section>

      {compact ? (
        <section className="grid grid-cols-1 gap-2">
          <SectionTitle title="Từng người" />
          <ul className="overflow-hidden rounded-xl border bg-card">
            {members.map(({ id, name }, index) => {
              const { spent, paid, due } = totals.members[id];
              return (
                <li key={id} className="flex items-center gap-3 px-4 py-2.5">
                  <MemberAvatar name={name} index={index} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.9375rem] leading-[1.375rem] font-semibold break-words">
                      {name}
                    </p>
                    <p className="text-xs leading-4 font-medium text-muted-foreground">
                      Tiêu {formatAmountText(spent)} · Đã trả {formatAmountText(paid)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={cn(
                        "text-[0.9375rem] leading-[1.375rem] font-semibold",
                        due > 0 && "text-expense",
                        due < 0 && "text-income",
                      )}
                    >
                      {money(due)}
                    </p>
                    <p className="text-xs leading-4 font-medium text-muted-foreground">
                      {due > 0 ? "Cần bù" : due < 0 ? "Nhận lại" : "Đã đủ"}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Stat({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="min-w-32 flex-1 basis-auto">
      <p className="text-xs leading-4 font-medium text-muted-foreground">{label}</p>
      <p className={cn("text-[0.9375rem] leading-[1.375rem] font-semibold", className)}>{value}</p>
    </div>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-[0.8125rem] leading-[1.125rem] font-medium text-warning">
      <TriangleAlert aria-hidden className="size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
