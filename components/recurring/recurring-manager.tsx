"use client";

import { useState } from "react";
import { Ellipsis, Plus, Repeat } from "lucide-react";
import {
  confirmRecurringAction,
  deleteRecurringAction,
  setRecurringStatusAction,
  skipRecurringAction,
} from "@/actions/recurring";
import { CategoryIcon } from "@/components/category-icon";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageHeader } from "@/components/layout/page-header";
import { RecurringConfirmDialog } from "@/components/recurring/recurring-confirm-dialog";
import { RecurringDialog } from "@/components/recurring/recurring-dialog";
import {
  recordedMessage,
  useRecurringOverview,
} from "@/components/recurring/use-recurring-action";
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
import { Skeleton } from "@/components/ui/skeleton";
import { useAction } from "@/components/use-action";
import { useConfirmLink } from "@/components/use-confirm-link";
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

export function RecurringManager() {
  const query = useRecurringOverview();
  const { pending, run } = useAction();
  const [form, setForm] = useState<{ open: boolean; rule: RecurringRuleClient | null }>({
    open: false,
    rule: null,
  });
  const [confirming, setConfirming] = useState<RecurringRuleClient | null>(null);
  const [deleting, setDeleting] = useState<RecurringRuleClient | null>(null);

  useConfirmLink(Boolean(query.data) && !query.isFetching, (id) =>
    setConfirming(
      query.data?.rules.find(
        (rule) => rule.id === id && rule.status === "active" && rule.pendingCount > 0,
      ) ?? null,
    ),
  );

  if (query.isError) {
    return (
      <div className="space-y-3">
        <PageHeader title="Giao dịch định kỳ" back />
        <p className="text-sm text-muted-foreground">Không tải được khoản định kỳ.</p>
        <Button variant="outline" onClick={() => query.refetch()}>
          Thử lại
        </Button>
      </div>
    );
  }
  if (!query.data) {
    return (
      <div className="space-y-4">
        <PageHeader title="Giao dịch định kỳ" back />
        <Skeleton className="h-16 w-full" />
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
          className="-mr-2 shrink-0 text-muted-foreground"
          aria-label={`Tùy chọn cho ${rule.name}`}
        >
          <Ellipsis className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onSelect={() => edit(rule)}>
          Sửa
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={pending}
          onSelect={() => setStatus(rule, rule.status === "active" ? "paused" : "active")}
        >
          {rule.status === "active" ? "Tạm dừng" : "Bật lại"}
        </DropdownMenuItem>
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => setDeleting(rule)}
        >
          Xóa
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title="Giao dịch định kỳ" back>
        <Button
          variant="outline"
          size="icon"
          className="text-primary"
          aria-label="Thêm khoản định kỳ"
          onClick={() => edit(null)}
        >
          <Plus />
        </Button>
      </PageHeader>

      {rules.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
            <Repeat className="size-8 text-muted-foreground" />
            <p className="font-medium">Chưa có khoản định kỳ</p>
            <p className="text-sm text-muted-foreground">
              Thêm tiền nhà, internet, lương để ứng dụng tự ghi đúng ngày.
            </p>
            <Button className="mt-2" onClick={() => edit(null)}>
              Thêm khoản đầu tiên
            </Button>
          </CardContent>
        </Card>
      ) : (
        <SummaryStrip
          items={[
            { label: "Chi cố định mỗi tháng", amount: monthlyExpense, tone: "expense" },
            { label: "Thu cố định mỗi tháng", amount: monthlyIncome, tone: "income" },
          ]}
        />
      )}

      {waiting.length > 0 ? (
        <Section title="Chờ xác nhận">
          {waiting.map((rule) => (
            <div key={rule.id} className="space-y-3 py-3">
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
                  variant="secondary"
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
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => confirmRecurringAction({ id: rule.id, date: rule.nextDate }),
                      recordedMessage(rule),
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
            <div key={rule.id} className="py-2.5">
              <RuleRow
                rule={rule}
                detail={[
                  formatDate(keyToLocalDate(rule.nextDate)),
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
            <div key={rule.id} className="space-y-3 py-3">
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
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left"
      >
        <CategoryIcon icon={rule.categoryIcon} color={rule.categoryColor} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem] leading-[1.375rem] font-semibold">
            {rule.name}
          </span>
          <span className="block text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
            {detail.filter(Boolean).join(" · ")}
          </span>
        </span>
        <span
          className={cn(
            "shrink-0 text-[0.9375rem] font-semibold",
            rule.type === "income" ? "text-income" : "text-expense",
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
