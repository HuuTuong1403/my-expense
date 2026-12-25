"use client";

import { useState } from "react";
import Link from "next/link";
import { CategoryIcon } from "@/components/category-icon";
import { SectionTitle, sectionLinkClass } from "@/components/section-title";
import { TemplateDialog } from "@/components/templates/template-dialog";
import { useRecordTemplate, useTemplates } from "@/components/templates/use-templates";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TEMPLATE_HOME_MAX } from "@/lib/validations/template";
import type { QuickTemplateClient } from "@/types";

/** One-tap shortcuts on the overview; hidden until a template is put there. */
export function QuickRecordSection() {
  const { data } = useTemplates();
  const { recordingId, record } = useRecordTemplate();
  const [form, setForm] = useState<{ open: boolean; template: QuickTemplateClient | null }>({
    open: false,
    template: null,
  });

  const shown = (data ?? []).filter((item) => item.onHome).slice(0, TEMPLATE_HOME_MAX);
  if (shown.length === 0) {
    return null;
  }

  return (
    <section className="space-y-3">
      <SectionTitle
        title="Ghi nhanh"
        action={
          <Link href="/templates" className={sectionLinkClass}>
            Sửa mẫu
          </Link>
        }
      />
      <div className="grid grid-cols-3 gap-2">
        {shown.map((template) => (
          <button
            key={template.id}
            type="button"
            disabled={recordingId !== null}
            aria-label={`Ghi nhanh ${template.name}, ${formatVnd(template.amount)}`}
            onClick={() =>
              template.broken ? setForm({ open: true, template }) : void record(template)
            }
            className="flex min-w-0 flex-col items-start gap-2 rounded-xl border bg-card p-3 text-left outline-none transition-colors hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
          >
            <CategoryIcon
              icon={template.categoryIcon || undefined}
              color={template.categoryColor || undefined}
              className="size-9 text-lg"
            />
            <span className="w-full min-w-0 text-[0.8125rem] leading-[1.125rem] font-medium">
              <span className="block truncate">{template.name}</span>
              <span
                className={cn(
                  "block truncate",
                  template.broken ? "text-warning" : "text-muted-foreground",
                )}
              >
                {template.broken ? "Cần sửa" : formatVnd(template.amount)}
              </span>
            </span>
          </button>
        ))}
      </div>
      <TemplateDialog
        open={form.open}
        template={form.template}
        onOpenChange={(open) => setForm((current) => ({ ...current, open }))}
      />
    </section>
  );
}
