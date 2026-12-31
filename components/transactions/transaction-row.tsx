"use client";

import { CreditCard, HandCoins, Paperclip, Repeat } from "lucide-react";
import { CategoryIcon } from "@/components/category-icon";
import { Checkbox } from "@/components/ui/checkbox";
import { formatTime, formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TransactionClient } from "@/types";

interface TransactionRowProps {
  item: TransactionClient;
  onClick?: () => void;
  onViewReceipts?: () => void;
  selected?: boolean;
  /** Shows the checkbox. */
  onSelectedChange?: () => void;
  /** Without a checkbox, keeps its room so that the row lines up with the others. */
  keepCheckboxSpace?: boolean;
  /** Shown before the note instead of the time, e.g. a date. */
  when?: string;
}

export function TransactionRow({
  item,
  onClick,
  onViewReceipts,
  selected,
  onSelectedChange,
  keepCheckboxSpace,
  when = formatTime(item.occurredAt),
}: TransactionRowProps) {
  const isDebt = item.type === "debt";
  // A debt has no category: its note says what it is, and money moves one way.
  const title = isDebt
    ? item.note
    : item.type === "transfer"
      ? `${item.fromWalletName} → ${item.toWalletName}`
      : item.categoryName;
  const detail = isDebt
    ? (item.fromWalletName ?? item.toWalletName)
    : item.note || (item.type === "transfer" ? "Chuyển ví" : item.walletName);
  const moneyOut = item.type === "expense" || (isDebt && Boolean(item.fromWalletId));
  const moneyIn = item.type === "income" || (isDebt && Boolean(item.toWalletId));

  return (
    <div
      className={cn(
        "relative flex min-h-16 items-center gap-3 px-4 py-2.5 transition-colors",
        onClick && "hover:bg-muted/60",
        selected && "bg-primary-soft hover:bg-primary-soft",
      )}
    >
      {onSelectedChange ? (
        <Checkbox
          checked={selected}
          onCheckedChange={onSelectedChange}
          aria-label={`Chọn ${title} ${formatVnd(item.amount)}`}
          className="z-10"
        />
      ) : keepCheckboxSpace ? (
        <span className="size-6 shrink-0" aria-hidden />
      ) : null}
      {isDebt ? (
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
          <HandCoins className="size-5.5" aria-hidden />
        </span>
      ) : (
        <CategoryIcon icon={item.categoryIcon} color={item.categoryColor} fallback="MdSwapHoriz" />
      )}
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[0.9375rem] leading-[1.375rem] font-semibold">
          {onClick ? (
            // The whole row is the button; the receipt link sits above it.
            <button
              type="button"
              className="truncate text-left outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
              onClick={onClick}
            >
              {title}
            </button>
          ) : (
            <span className="truncate">{title}</span>
          )}
          {item.recurringId ? (
            <Repeat
              className="size-3.5 shrink-0 text-muted-foreground"
              role="img"
              aria-label="Giao dịch định kỳ"
            />
          ) : null}
          {item.installmentId ? (
            <CreditCard
              className="size-3.5 shrink-0 text-muted-foreground"
              role="img"
              aria-label="Giao dịch trả góp"
            />
          ) : null}
          {item.receipts.length > 0 && onViewReceipts ? (
            <button
              type="button"
              aria-label="Xem ảnh hoá đơn"
              title="Xem ảnh hoá đơn"
              className="relative z-10 inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-muted-foreground after:absolute after:-inset-2.5 hover:text-foreground"
              onClick={onViewReceipts}
            >
              <Paperclip className="size-3.5" />
              {item.receipts.length > 1 ? item.receipts.length : null}
            </button>
          ) : null}
        </p>
        <p className="truncate text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
          {when}
          {detail ? ` · ${detail}` : ""}
        </p>
      </div>
      <p
        className={cn(
          "shrink-0 text-[0.9375rem] font-semibold",
          item.type === "income" && "text-income",
          item.type === "expense" && "text-expense",
        )}
      >
        {moneyIn ? "+" : moneyOut ? "-" : ""}
        {formatVnd(item.amount)}
      </p>
    </div>
  );
}
