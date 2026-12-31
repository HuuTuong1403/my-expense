"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  ChartPie,
  CreditCard,
  HandCoins,
  House,
  Landmark,
  PiggyBank,
  Repeat,
  Settings,
  Tags,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const NAV_ITEMS = [
  { href: "/", label: "Tổng quan", icon: House },
  { href: "/transactions", label: "Giao dịch", icon: ArrowLeftRight },
  { href: "/budgets", label: "Ngân sách", icon: PiggyBank },
  { href: "/recurring", label: "Định kỳ", icon: Repeat },
  { href: "/installments", label: "Trả góp", icon: CreditCard },
  { href: "/debts", label: "Ghi nợ", icon: HandCoins },
  { href: "/groups", label: "Chi tiêu nhóm", icon: Users },
  { href: "/templates", label: "Mẫu ghi nhanh", icon: Zap },
  { href: "/reports", label: "Báo cáo", icon: ChartPie },
  { href: "/wallets", label: "Ví", icon: Wallet },
  { href: "/savings", label: "Sổ tiết kiệm", icon: Landmark },
  { href: "/categories", label: "Danh mục", icon: Tags },
  { href: "/settings", label: "Cài đặt", icon: Settings },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function NavLinks({ className }: { className?: string }) {
  const pathname = usePathname();

  return (
    <nav className={cn("flex flex-col gap-1", className)}>
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-11 items-center gap-3 rounded-lg px-3 text-[0.9375rem] transition-colors",
              active
                ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-5" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
