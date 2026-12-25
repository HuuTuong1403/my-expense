"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, Ellipsis, House, PiggyBank, Plus } from "lucide-react";
import { isActive } from "@/components/layout/nav-links";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/", label: "Tổng quan", icon: House },
  { href: "/transactions", label: "Giao dịch", icon: ArrowLeftRight },
  null,
  { href: "/budgets", label: "Ngân sách", icon: PiggyBank },
  { href: "/more", label: "Thêm", icon: Ellipsis },
];

/** Only the main tabs show the bar; pages opened from "Thêm" have a back button. */
export function hasBottomNav(pathname: string) {
  return ITEMS.some((item) => item && isActive(pathname, item.href));
}

export function BottomNav({ onAdd }: { onAdd: () => void }) {
  const pathname = usePathname();
  if (!hasBottomNav(pathname)) {
    return null;
  }

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="mx-auto grid h-[4.5rem] max-w-md grid-cols-5 items-center px-1">
        {ITEMS.map((item) => {
          if (!item) {
            return (
              <button
                key="add"
                type="button"
                aria-label="Thêm giao dịch"
                onClick={onAdd}
                className="mx-auto flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95"
              >
                <Plus className="size-6" />
              </button>
            );
          }
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-14 flex-col items-center justify-center gap-1 rounded-lg text-xs leading-4 font-medium",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <Icon className="size-[1.375rem]" />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
