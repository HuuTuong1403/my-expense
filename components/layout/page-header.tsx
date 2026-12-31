"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { useAddTransaction } from "@/components/layout/add-transaction-context";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  /** Pages reached from "Thêm" show a back button on mobile. */
  back?: boolean;
  /** Shows a back button that does this instead, at every width. */
  onBack?: () => void;
  /** Icon buttons for this page. */
  children?: React.ReactNode;
}

export function PageHeader({ title, subtitle, back, onBack, children }: PageHeaderProps) {
  const addTransaction = useAddTransaction();

  return (
    <header className="flex min-h-11 items-center gap-2">
      {onBack ? (
        <Button
          variant="ghost"
          size="icon"
          className="-ml-2"
          aria-label="Quay lại"
          onClick={onBack}
        >
          <ChevronLeft />
        </Button>
      ) : back ? (
        <Button variant="ghost" size="icon" className="-ml-2 md:hidden" asChild>
          <Link href="/more" aria-label="Quay lại">
            <ChevronLeft />
          </Link>
        </Button>
      ) : null}
      <div className="min-w-0 flex-1">
        {subtitle ? (
          <p className="text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground first-letter:uppercase">
            {subtitle}
          </p>
        ) : null}
        <h1
          className={cn(
            "truncate font-semibold md:text-[1.375rem] md:leading-7",
            back || onBack || subtitle ? "text-[1.0625rem] leading-6" : "text-[1.375rem] leading-7",
          )}
        >
          {title}
        </h1>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {children}
        <Button className="hidden px-5 md:inline-flex" onClick={addTransaction}>
          Thêm giao dịch
        </Button>
      </div>
    </header>
  );
}
