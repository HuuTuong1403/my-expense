"use client";

import { useState } from "react";
import { MoreVertical, Plus, Repeat } from "lucide-react";
import {
  confirmRecurringAction,
  deleteRecurringAction,
  setRecurringStatusAction,
  skipRecurringAction,
} from "@/actions/recurring";
import { AppIcon } from "@/components/app-icon";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { RecurringConfirmDialog } from "@/components/recurring/recurring-confirm-dialog";
import { RecurringDialog } from "@/components/recurring/recurring-dialog";
import {
  useRecurringAction,
  useRecurringOverview,
} from "@/components/recurring/use-recurring-action";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { keyToLocalDate } from "@/lib/date-range";
import { formatDate, formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RecurringFrequency, RecurringRuleClient } from "@/types";

const FREQUENCY_LABEL: Record<RecurringFrequency, string> = {
  week: "Mỗi tuần",
  month: "Mỗi tháng",
  year: "Mỗi năm",
};
const MODE_LABEL = { auto: "Tự ghi", confirm: "Nhắc" };
const ISSUE_LABEL = {
  wallet: "Ví không còn dùng được",
  category: "Danh mục không còn dùng được",
};
const TOUCH = "h-11 md:h-8";

export function RecurringManager() {
  const query = useRecurringOverview();
  const { pending, run } = useRecurringAction();
  const [form, setForm] = useState<{ open: boolean; rule: RecurringRuleClient | null }>({
    open: false,
    rule: null,
  });
  const [confirming, setConfirming] = useState<RecurringRuleClient | null>(null);
  const [deleting, setDeleting] = useState<RecurringRuleClient | null>(null);

  if (query.isError) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Không tải được khoản định kỳ.</p>
        <Button variant="outline" className={TOUCH} onClick={() => query.refetch()}>
          Thử lại
        </Button>
      </div>
    );
  }
  if (!query.data) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  const { rules, today, monthlyExpense, monthlyIncome } = query.data;
  const active = rules.filter((rule) => rule.status === "active");
  const waiting = active.filter((rule) => rule.pendingCount > 0);
  const upcoming = active.filter((rule) => rule.pendingCount === 0);
  const paused = rules.filter((rule) => rule.status === "paused");

  const edit = (rule: RecurringRuleClient | null) => setForm({ open: true, rule });
  const setStatus = (rule: RecurringRuleClient, status: "active" | "paused") =>
    run(
      () => setRecurringStatusAction({ id: rule.id, status }),
      status === "active" ? `Đã bật lại ${rule.name}` : `Đã tạm dừng ${rule.name}`,
    );

  const menu = (rule: RecurringRuleClient) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2 size-11 shrink-0 md:size-8"
          aria-label={`Tùy chọn cho ${rule.name}`}
        >
          <MoreVertical className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem className="min-h-11 md:min-h-8" onSelect={() => edit(rule)}>
          Sửa
        </DropdownMenuItem>
        <DropdownMenuItem
          className="min-h-11 md:min-h-8"
          disabled={pending}
          onSelect={() => setStatus(rule, rule.status === "active" ? "paused" : "active")}
        >
          {rule.status === "active" ? "Tạm dừng" : "Bật lại"}
        </DropdownMenuItem>
        <DropdownMenuItem
          className="min-h-11 md:min-h-8"
          variant="destructive"
          onSelect={() => setDeleting(rule)}
        >
          Xóa
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="space-y-4">
      <Button className={TOUCH} onClick={() => edit(null)}>
        <Plus className="size-4" />
        Thêm khoản định kỳ
      </Button>

      {rules.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
            <Repeat className="size-8 text-muted-foreground" />
            <p className="font-medium">Chưa có khoản định kỳ</p>
            <p className="text-sm text-muted-foreground">
              Thêm tiền nhà, internet, lương để ứng dụng tự ghi đúng ngày.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="grid grid-cols-2 gap-3">
            <Total label="Chi cố định mỗi tháng" amount={monthlyExpense} className="text-rose-600" />
            <Total label="Thu cố định mỗi tháng" amount={monthlyIncome} className="text-emerald-600" />
          </CardContent>
        </Card>
      )}

      {waiting.length > 0 ? (
        <Section title="Chờ xác nhận">
          {waiting.map((rule) => (
            <div key={rule.id} className="space-y-3 py-3 first:pt-0 last:pb-0">
              <RuleRow
                rule={rule}
                detail={[
                  rule.nextDate === today ? "Hôm nay" : formatDate(keyToLocalDate(rule.nextDate)),
                  rule.walletName,
                  rule.pendingCount > 1 ? `Còn ${rule.pendingCount} kỳ` : null,
                ]}
                onClick={() => setConfirming(rule)}
                actions={menu(rule)}
              />
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  className={TOUCH}
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => skipRecurringAction({ id: rule.id, date: rule.nextDate }),
                      `Đã bỏ qua kỳ ${formatDate(keyToLocalDate(rule.nextDate))}`,
                    )
                  }
                >
                  Bỏ qua
                </Button>
                <Button
                  className={TOUCH}
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => confirmRecurringAction({ id: rule.id, date: rule.nextDate }),
                      `Đã ghi ${rule.name}`,
                    )
                  }
                >
                  Ghi
                </Button>
              </div>
            </div>
          ))}
        </Section>
      ) : null}

      {upcoming.length > 0 ? (
        <Section title="Sắp tới">
          {upcoming.map((rule) => (
            <div key={rule.id} className="py-3 first:pt-0 last:pb-0">
              <RuleRow
                rule={rule}
                detail={[
                  formatDate(keyToLocalDate(rule.nextDate)),
                  FREQUENCY_LABEL[rule.frequency],
                  MODE_LABEL[rule.mode],
                ]}
                onClick={() => edit(rule)}
                actions={menu(rule)}
              />
            </div>
          ))}
        </Section>
      ) : null}

      {paused.length > 0 ? (
        <Section title="Tạm dừng">
          {paused.map((rule) => (
            <div key={rule.id} className="space-y-3 py-3 first:pt-0 last:pb-0">
              <RuleRow
                rule={rule}
                detail={[FREQUENCY_LABEL[rule.frequency], MODE_LABEL[rule.mode]]}
                onClick={() => edit(rule)}
                actions={menu(rule)}
              />
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-destructive">
                  {rule.issue ? ISSUE_LABEL[rule.issue] : null}
                </p>
                <Button
                  variant="outline"
                  className={TOUCH}
                  disabled={pending}
                  onClick={() => (rule.issue ? edit(rule) : setStatus(rule, "active"))}
                >
                  {rule.issue ? "Sửa" : "Bật lại"}
                </Button>
              </div>
            </div>
          ))}
        </Section>
      ) : null}

      <RecurringDialog
        open={form.open}
        rule={form.rule}
        today={today}
        onOpenChange={(open) => setForm((current) => ({ ...current, open }))}
      />
      <RecurringConfirmDialog
        rule={confirming}
        today={today}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={`Xóa ${deleting?.name ?? "khoản định kỳ"}?`}
        description="Các giao dịch đã ghi vẫn được giữ lại."
        confirmLabel="Xóa"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          await run(() => deleteRecurringAction({ id: deleting.id }), `Đã xóa ${deleting.name}`);
          setDeleting(null);
        }}
      />
    </div>
  );
}

function Total({ label, amount, className }: { label: string; amount: number; className: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("text-base font-semibold break-words", className)}>{formatVnd(amount)}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold">{title}</h2>
      <Card>
        <CardContent className="divide-y">{children}</CardContent>
      </Card>
    </section>
  );
}

function RuleRow({
  rule,
  detail,
  onClick,
  actions,
}: {
  rule: RecurringRuleClient;
  detail: (string | null | undefined)[];
  onClick: () => void;
  actions: React.ReactNode;
}) {
  const color = rule.categoryColor ?? "#64748b";
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left"
      >
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-full"
          style={{ color, backgroundColor: `${color}22` }}
        >
          <AppIcon name={rule.categoryIcon ?? "MdCategory"} className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{rule.name}</span>
          <span className="block text-xs text-muted-foreground">
            {detail.filter(Boolean).join(" · ")}
          </span>
        </span>
        <span
          className={cn(
            "shrink-0 font-semibold",
            rule.type === "income" ? "text-emerald-600" : "text-rose-600",
          )}
        >
          {rule.type === "income" ? "+" : "-"}
          {formatVnd(rule.amount)}
        </span>
      </button>
      {actions}
    </div>
  );
}
