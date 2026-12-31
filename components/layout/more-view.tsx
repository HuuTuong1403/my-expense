"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ChartPie,
  ChevronRight,
  CreditCard,
  FileSpreadsheet,
  HandCoins,
  Landmark,
  Repeat,
  Settings,
  Tags,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { listSavingsAccountsAction } from "@/actions/savings";
import { useDebts } from "@/components/debts/use-debts";
import { useGroups } from "@/components/groups/use-groups";
import { useInstallments } from "@/components/installments/use-installments";
import { InstallCard } from "@/components/layout/install-card";
import { PageHeader } from "@/components/layout/page-header";
import { useRecurringOverview } from "@/components/recurring/use-recurring-action";
import { SectionTitle } from "@/components/section-title";
import { useTemplates } from "@/components/templates/use-templates";
import { ExcelDialog } from "@/components/transactions/excel-dialog";
import { Card } from "@/components/ui/card";
import { useSelectedWallet } from "@/components/wallets/selected-wallet-context";
import { dueDebts } from "@/lib/debt";

export function MoreView() {
  const { wallets } = useSelectedWallet();
  const recurring = useRecurringOverview();
  const installments = useInstallments();
  const debts = useDebts();
  const groups = useGroups();
  const templates = useTemplates();
  const savings = useQuery({
    queryKey: ["savings-accounts"],
    queryFn: async () => {
      const result = await listSavingsAccountsAction();
      if (!result.success || !result.data) {
        throw new Error("Không tải được sổ tiết kiệm");
      }
      return result.data;
    },
  });
  const [excelOpen, setExcelOpen] = useState(false);

  const openAccounts =
    savings.data?.items.filter((account) => account.status === "active").length ?? 0;
  const waiting = recurring.data?.rules.filter((rule) => rule.pendingCount > 0).length ?? 0;
  const dueInstallments =
    installments.data?.items.filter((item) => item.pendingCount > 0).length ?? 0;
  const dueDebtCount = debts.data ? dueDebts(debts.data.items, debts.data.today).length : 0;

  return (
    <div className="space-y-4">
      <PageHeader title="Thêm" />
      <SectionTitle title="Quản lý tiền" />
      <Card className="gap-0 py-1">
        <MoreRow href="/wallets" icon={Wallet} label="Ví" detail={`${wallets.length} ví`} />
        <MoreRow
          href="/savings"
          icon={Landmark}
          label="Sổ tiết kiệm"
          detail={openAccounts > 0 ? `${openAccounts} sổ đang gửi` : undefined}
        />
        <MoreRow
          href="/recurring"
          icon={Repeat}
          label="Giao dịch định kỳ"
          detail={waiting > 0 ? `${waiting} khoản chờ xác nhận` : undefined}
        />
        <MoreRow
          href="/installments"
          icon={CreditCard}
          label="Trả góp"
          detail={dueInstallments > 0 ? `${dueInstallments} khoản đến hạn` : undefined}
        />
        <MoreRow
          href="/debts"
          icon={HandCoins}
          label="Ghi nợ"
          detail={dueDebtCount > 0 ? `${dueDebtCount} khoản đến hẹn` : undefined}
        />
        <MoreRow
          href="/groups"
          icon={Users}
          label="Chi tiêu nhóm"
          detail={groups.data?.length ? `${groups.data.length} nhóm` : undefined}
        />
        <MoreRow href="/reports" icon={ChartPie} label="Báo cáo" />
      </Card>
      <SectionTitle title="Thiết lập" />
      <Card className="gap-0 py-1">
        <MoreRow
          href="/templates"
          icon={Zap}
          label="Mẫu ghi nhanh"
          detail={templates.data?.length ? `${templates.data.length} mẫu` : undefined}
        />
        <MoreRow href="/categories" icon={Tags} label="Danh mục" />
        <MoreRow
          icon={FileSpreadsheet}
          label="Nhập / xuất Excel"
          onClick={() => setExcelOpen(true)}
        />
        <MoreRow
          href="/settings"
          icon={Settings}
          label="Cài đặt"
          detail="Giao diện, đăng nhập sinh trắc học"
        />
      </Card>
      <InstallCard />
      <ExcelDialog open={excelOpen} onOpenChange={setExcelOpen} />
    </div>
  );
}

function MoreRow({
  href,
  onClick,
  icon: Icon,
  label,
  detail,
}: {
  href?: string;
  onClick?: () => void;
  icon: LucideIcon;
  label: string;
  detail?: string;
}) {
  const className =
    "flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset";
  const content = (
    <>
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] leading-[1.375rem] font-semibold">{label}</span>
        {detail ? (
          <span className="block text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
            {detail}
          </span>
        ) : null}
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
    </>
  );
  return href ? (
    <Link href={href} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" className={className} onClick={onClick}>
      {content}
    </button>
  );
}
