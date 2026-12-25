"use client";

import { useState } from "react";
import { Ellipsis, Plus, Zap } from "lucide-react";
import { deleteTemplateAction } from "@/actions/templates";
import { CategoryIcon } from "@/components/category-icon";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useAddTransactionFrom } from "@/components/layout/add-transaction-context";
import { PageHeader } from "@/components/layout/page-header";
import { TemplateDialog } from "@/components/templates/template-dialog";
import { useRecordTemplate, useTemplates } from "@/components/templates/use-templates";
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
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { QuickTemplateClient } from "@/types";

export function TemplatesManager() {
  const query = useTemplates();
  const { run } = useAction();
  const { recordingId, record } = useRecordTemplate();
  const addFrom = useAddTransactionFrom();
  const [form, setForm] = useState<{ open: boolean; template: QuickTemplateClient | null }>({
    open: false,
    template: null,
  });
  const [deleting, setDeleting] = useState<QuickTemplateClient | null>(null);

  const edit = (template: QuickTemplateClient | null) => setForm({ open: true, template });
  const templates = query.data;

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title="Mẫu ghi nhanh" back>
        <Button
          variant="outline"
          size="icon"
          className="text-primary"
          aria-label="Thêm mẫu"
          onClick={() => edit(null)}
        >
          <Plus />
        </Button>
      </PageHeader>

      {query.isError ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Không tải được mẫu ghi nhanh.</p>
          <Button variant="outline" onClick={() => query.refetch()}>
            Thử lại
          </Button>
        </div>
      ) : !templates ? (
        <Skeleton className="h-40 w-full" />
      ) : templates.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
            <Zap className="size-8 text-muted-foreground" />
            <p className="font-medium">Chưa có mẫu ghi nhanh</p>
            <p className="text-sm text-muted-foreground">
              Lưu những khoản hay lặp như cà phê, gửi xe để ghi bằng một lần chạm.
            </p>
            <Button className="mt-2" onClick={() => edit(null)}>
              Thêm mẫu
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <p className="text-muted-foreground">
            Chạm vào mẫu để ghi ngay với ví và danh mục đã lưu.
          </p>
          <Card className="gap-0 py-1">
            {templates.map((template) => (
              <div key={template.id} className="flex items-center gap-1 pr-2">
                <button
                  type="button"
                  disabled={recordingId !== null}
                  onClick={() => (template.broken ? edit(template) : void record(template))}
                  className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-lg py-2.5 pl-4 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
                >
                  <CategoryIcon
                    icon={template.categoryIcon || undefined}
                    color={template.categoryColor || undefined}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex gap-3 text-[0.9375rem] leading-[1.375rem] font-semibold">
                      <span className="min-w-0 flex-1 truncate">{template.name}</span>
                      <span
                        className={cn(
                          "shrink-0",
                          template.type === "income" ? "text-income" : "text-expense",
                        )}
                      >
                        {template.type === "income" ? "+" : "-"}
                        {formatVnd(template.amount)}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "block truncate text-[0.8125rem] leading-[1.125rem] font-medium",
                        template.broken ? "text-warning" : "text-muted-foreground",
                      )}
                    >
                      {[
                        template.broken ? "Cần sửa" : template.walletName,
                        template.onHome ? "Ở Tổng quan" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-muted-foreground"
                      aria-label={`Tùy chọn cho ${template.name}`}
                    >
                      <Ellipsis className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    {template.broken ? null : (
                      <DropdownMenuItem
                        onSelect={() =>
                          addFrom({
                            type: template.type,
                            amount: template.amount,
                            walletId: template.walletId,
                            categoryId: template.categoryId,
                            note: template.name,
                          })
                        }
                      >
                        Ghi với số khác
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={() => edit(template)}>Sửa</DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(template)}>
                      Xóa
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </Card>
        </>
      )}

      <TemplateDialog
        open={form.open}
        template={form.template}
        onOpenChange={(open) => setForm((current) => ({ ...current, open }))}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={`Xóa mẫu ${deleting?.name ?? ""}?`}
        description="Các giao dịch đã ghi vẫn được giữ lại."
        confirmLabel="Xóa"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          await run(() => deleteTemplateAction({ id: deleting.id }), `Đã xóa mẫu ${deleting.name}`);
          setDeleting(null);
        }}
      />
    </div>
  );
}
