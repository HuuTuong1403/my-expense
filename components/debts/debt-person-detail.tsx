"use client";

import { useEffect } from "react";
import { Check, Ellipsis, Trash2 } from "lucide-react";
import { DueBadge } from "@/components/debts/debt-person-list";
import type { PayMode } from "@/components/debts/debt-payment-dialog";
import {
  DIRECTION_LABEL,
  debtTitle,
  walletLabel,
  type DebtTab,
} from "@/components/debts/use-debts";
import { HeroTotal } from "@/components/hero-total";
import { SectionTitle } from "@/components/section-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { shortDate, type PersonGroup } from "@/lib/debt";
import { formatVnd } from "@/lib/format";
import type { DebtClient, DebtPaymentClient } from "@/types";

interface DebtActions {
  onPay: (debt: DebtClient, mode: PayMode) => void;
  onEdit: (debt: DebtClient) => void;
  onDelete: (debt: DebtClient) => void;
  onDeletePayment: (debt: DebtClient, payment: DebtPaymentClient) => void;
}

interface DebtPersonDetailProps extends DebtActions {
  tab: DebtTab;
  group: PersonGroup;
  today: string;
  /** Debt a link points at. */
  linkedId: string | null;
}

export function DebtPersonDetail({
  tab,
  group,
  today,
  linkedId,
  ...actions
}: DebtPersonDetailProps) {
  useEffect(() => {
    if (linkedId) {
      document.getElementById(`debt-${linkedId}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [linkedId]);

  // The promised dates first, the earliest on top.
  const items =
    tab === "done"
      ? group.items
      : [...group.items].sort((a, b) =>
          (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"),
        );

  return (
    <div className="space-y-4 break-words">
      {tab === "done" ? (
        <SectionTitle title={`Đã xong với ${group.person}`} />
      ) : (
        <HeroTotal
          label={
            tab === "lend" ? `${group.person} còn nợ bạn` : `Bạn còn nợ ${group.person}`
          }
          amount={group.remaining}
        />
      )}
      {items.map((debt) => (
        <DebtCard key={debt.id} debt={debt} today={today} {...actions} />
      ))}
    </div>
  );
}

function DebtCard({
  debt,
  today,
  onPay,
  onEdit,
  onDelete,
  onDeletePayment,
}: DebtActions & { debt: DebtClient; today: string }) {
  const active = debt.status === "active";
  const title = debtTitle(debt);
  // Stored in the order they were recorded; the newest comes first here.
  const payments = [...debt.payments].reverse().sort((a, b) => b.date.localeCompare(a.date));

  return (
    <Card id={`debt-${debt.id}`} className="scroll-my-4">
      <CardContent className="space-y-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-[0.9375rem] leading-[1.375rem] font-semibold">{title}</h3>
            <p className="text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
              {DIRECTION_LABEL[debt.direction]} {shortDate(debt.date, today)} · {walletLabel(debt)}
            </p>
          </div>
          <div className="-mt-1 -mr-2 flex shrink-0 items-center gap-1">
            {active ? <DueBadge dueDate={debt.dueDate} today={today} showDays /> : null}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground"
                  aria-label={`Tùy chọn cho ${title}`}
                >
                  <Ellipsis className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onSelect={() => onEdit(debt)}>Sửa</DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => onDelete(debt)}>
                  Xóa
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-x-3">
          <div>
            <p className="text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
              {active ? "Còn nợ" : "Đã trả đủ"}
            </p>
            <p className="text-xl leading-7 font-semibold">
              {formatVnd(active ? debt.remaining : debt.amount)}
            </p>
          </div>
          {active ? (
            <p className="text-[0.8125rem] leading-6 font-medium text-muted-foreground">
              trong {formatVnd(debt.amount)}
            </p>
          ) : null}
        </div>

        {/* The same progress is written right above. */}
        {active && debt.paidAmount > 0 ? (
          <Progress value={(debt.paidAmount / debt.amount) * 100} aria-hidden />
        ) : null}

        {payments.length > 0 ? (
          <ul aria-label="Các lần trả">
            {payments.map((payment) => {
              const date = shortDate(payment.date, today);
              return (
                <li
                  key={payment.id}
                  className="flex min-h-11 items-center gap-2 text-[0.8125rem] leading-[1.125rem] font-medium"
                >
                  <Check aria-hidden className="size-4 shrink-0 text-income" />
                  <span className="shrink-0 text-muted-foreground">{date}</span>
                  <span className="min-w-0 flex-1 text-muted-foreground">
                    {walletLabel(payment)}
                  </span>
                  <span className="shrink-0">{formatVnd(payment.amount)}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="-mr-2 text-muted-foreground"
                    aria-label={`Xóa lần trả ${formatVnd(payment.amount)} ngày ${date}`}
                    onClick={() => onDeletePayment(debt, payment)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : null}

        {active ? (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="soft" onClick={() => onPay(debt, "partial")}>
              Trả một phần
            </Button>
            <Button onClick={() => onPay(debt, "settle")}>Đã tất toán</Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
