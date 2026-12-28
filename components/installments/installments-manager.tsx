"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CreditCard, Ellipsis, Plus } from "lucide-react";
import { deleteInstallmentAction, reopenInstallmentAction } from "@/actions/installments";
import { CategoryIcon } from "@/components/category-icon";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { InstallmentConfirmDialog } from "@/components/installments/installment-confirm-dialog";
import { InstallmentDialog } from "@/components/installments/installment-dialog";
import { InstallmentSettleDialog } from "@/components/installments/installment-settle-dialog";
import { formatDateKey, useInstallments } from "@/components/installments/use-installments";
import { PageHeader } from "@/components/layout/page-header";
import { SectionTitle } from "@/components/section-title";
import { SummaryStrip } from "@/components/summary-strip";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useAction } from "@/components/use-action";
import { formatVnd } from "@/lib/format";
import type { InstallmentClient } from "@/types";

interface InstallmentsManagerProps {
  /** From a notification: opens the confirm dialog of this installment once. */
  confirmId?: string;
}

export function InstallmentsManager({ confirmId }: InstallmentsManagerProps) {
  const queryClient = useQueryClient();
  const query = useInstallments();
  const { pending, run } = useAction();
  const [form, setForm] = useState<{ open: boolean; item: InstallmentClient | null }>({
    open: false,
    item: null,
  });
  const [confirming, setConfirming] = useState<InstallmentClient | null>(null);
  const [settling, setSettling] = useState<InstallmentClient | null>(null);
  const [deleting, setDeleting] = useState<InstallmentClient | null>(null);
  const [linkedId, setLinkedId] = useState(confirmId);

  // The page may have just created the default category.
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: ["categories"] });
  }, [queryClient]);

  // Decided once, on fresh data: a cached list may miss a period that is now due.
  if (linkedId !== undefined && query.data && !query.isFetching) {
    setLinkedId(undefined);
    setConfirming(
      query.data.items.find((item) => item.id === linkedId && item.pendingCount > 0) ?? null,
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-3">
        <PageHeader title="Trả góp" back />
        <p className="text-sm text-muted-foreground">Không tải được khoản trả góp.</p>
        <Button variant="outline" onClick={() => query.refetch()}>
          Thử lại
        </Button>
      </div>
    );
  }
  if (!query.data) {
    return (
      <div className="space-y-4">
        <PageHeader title="Trả góp" back />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  const { items, today, remainingTotal, nextTotal } = query.data;
  const active = items.filter((item) => item.status === "active");
  const due = active.filter((item) => item.pendingCount > 0);
  const paying = active.filter((item) => item.pendingCount === 0);
  const completed = items.filter((item) => item.status === "completed");

  const edit = (item: InstallmentClient | null) => setForm({ open: true, item });

  const menu = (item: InstallmentClient) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2 shrink-0 text-muted-foreground"
          aria-label={`Tùy chọn cho ${item.name}`}
        >
          <Ellipsis className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onSelect={() => edit(item)}>Sửa</DropdownMenuItem>
        {item.status === "active" ? (
          <DropdownMenuItem onSelect={() => setSettling(item)}>Tất toán</DropdownMenuItem>
        ) : null}
        {item.settledDate ? (
          <DropdownMenuItem
            disabled={pending}
            onSelect={() =>
              run(() => reopenInstallmentAction({ id: item.id }), `Đã mở lại ${item.name}`)
            }
          >
            Mở lại
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(item)}>
          Xóa
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title="Trả góp" back>
        <Button
          variant="outline"
          size="icon"
          className="text-primary"
          aria-label="Thêm khoản trả góp"
          onClick={() => edit(null)}
        >
          <Plus />
        </Button>
      </PageHeader>

      {items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
            <CreditCard className="size-8 text-muted-foreground" />
            <p className="font-medium">Chưa có khoản trả góp</p>
            <p className="text-sm text-muted-foreground">
              Thêm khoản đang trả góp để được nhắc đúng ngày.
            </p>
            <Button className="mt-2" onClick={() => edit(null)}>
              Thêm khoản đầu tiên
            </Button>
          </CardContent>
        </Card>
      ) : (
        <SummaryStrip
          items={[
            { label: "Còn phải trả", amount: remainingTotal },
            { label: "Kỳ tới", amount: nextTotal, tone: "expense" },
          ]}
        />
      )}

      {due.length > 0 ? (
        <Section title="Đến hạn">
          {due.map((item) => (
            <div key={item.id} className="space-y-3 py-3">
              <InstallmentRow
                item={item}
                today={today}
                onClick={() => setConfirming(item)}
                actions={menu(item)}
              />
              <Button className="w-full" onClick={() => setConfirming(item)}>
                Xác nhận
              </Button>
            </div>
          ))}
        </Section>
      ) : null}

      {paying.length > 0 ? (
        <Section title="Đang trả">
          {paying.map((item) => (
            <div key={item.id} className="py-3">
              <InstallmentRow
                item={item}
                today={today}
                onClick={() => edit(item)}
                actions={menu(item)}
              />
            </div>
          ))}
        </Section>
      ) : null}

      {completed.length > 0 ? (
        <Section title="Đã hoàn thành">
          {completed.map((item) => (
            <div key={item.id} className="py-3">
              <InstallmentRow
                item={item}
                today={today}
                onClick={() => edit(item)}
                actions={menu(item)}
              />
            </div>
          ))}
        </Section>
      ) : null}

      <InstallmentDialog
        open={form.open}
        item={form.item}
        today={today}
        onOpenChange={(open) => setForm((current) => ({ ...current, open }))}
      />
      <InstallmentConfirmDialog
        item={confirming}
        today={today}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
      />
      <InstallmentSettleDialog
        item={settling}
        today={today}
        onOpenChange={(open) => {
          if (!open) setSettling(null);
        }}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={`Xóa ${deleting?.name ?? "khoản trả góp"}?`}
        description="Các giao dịch đã ghi vẫn được giữ lại."
        confirmLabel="Xóa"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          await run(() => deleteInstallmentAction({ id: deleting.id }), `Đã xóa ${deleting.name}`);
          setDeleting(null);
        }}
      />
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <SectionTitle title={title} />
      <Card className="py-1">
        <CardContent>{children}</CardContent>
      </Card>
    </section>
  );
}

function statusText(item: InstallmentClient, today: string): string {
  if (item.settledDate) {
    return `Đã tất toán ${formatDateKey(item.settledDate)}`;
  }
  if (!item.nextDate) {
    return "Đã trả xong";
  }
  const date = item.nextDate === today ? "Hôm nay" : formatDateKey(item.nextDate);
  return item.pendingCount > 1 ? `${date} · Còn ${item.pendingCount} kỳ` : date;
}

function InstallmentRow({
  item,
  today,
  onClick,
  actions,
}: {
  item: InstallmentClient;
  today: string;
  onClick: () => void;
  actions: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onClick}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left"
        >
          <CategoryIcon icon={item.categoryIcon} color={item.categoryColor} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[0.9375rem] leading-[1.375rem] font-semibold">
              {item.name}
            </span>
            <span className="block text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
              {statusText(item, today)}
            </span>
          </span>
          {item.nextDate ? (
            <span className="shrink-0 text-[0.9375rem] font-semibold text-expense">
              -{formatVnd(item.nextAmount)}
            </span>
          ) : null}
        </button>
        {actions}
      </div>
      {/* The same progress is written right below. */}
      <Progress value={(item.paidCount / item.months) * 100} aria-hidden />
      <div className="flex justify-between gap-3 text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
        <span>
          {item.paidCount}/{item.months} kỳ
        </span>
        <span>Kết thúc {formatDateKey(item.endDate)}</span>
      </div>
    </div>
  );
}
