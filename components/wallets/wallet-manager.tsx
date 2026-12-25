"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ellipsis, Plus } from "lucide-react";
import { toast } from "sonner";
import { archiveWalletAction, getWalletTotals } from "@/actions/wallets";
import { CategoryIcon } from "@/components/category-icon";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { HeroTotal } from "@/components/hero-total";
import { PageHeader } from "@/components/layout/page-header";
import { SectionTitle } from "@/components/section-title";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TransferDialog } from "@/components/wallets/transfer-dialog";
import { WalletDialog } from "@/components/wallets/wallet-dialog";
import { formatVnd, WALLET_TYPE_LABEL } from "@/lib/format";
import type { WalletClient } from "@/types";

export function WalletManager() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["wallet-totals"], queryFn: getWalletTotals });
  const [editing, setEditing] = useState<WalletClient | null | undefined>(undefined);
  const [transferOpen, setTransferOpen] = useState(false);
  const [deleting, setDeleting] = useState<WalletClient | null>(null);

  const data = query.data;
  const wallets = data?.wallets ?? [];
  const spending = wallets.filter((wallet) => wallet.type !== "credit");
  const groups = [
    { title: "Tính vào tổng", wallets: spending.filter((wallet) => wallet.includeInTotal) },
    { title: "Không tính vào tổng", wallets: spending.filter((wallet) => !wallet.includeInTotal) },
    { title: "Thẻ tín dụng", wallets: wallets.filter((wallet) => wallet.type === "credit") },
  ].filter((group) => group.wallets.length > 0);

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title="Ví" back />
      <HeroTotal
        label="Tài sản khả dụng"
        amount={data?.totalAvailable ?? 0}
        note={
          data && data.creditDebt > 0
            ? `Dư nợ thẻ tín dụng ${formatVnd(data.creditDebt)}`
            : undefined
        }
      />
      <div className="grid grid-cols-2 gap-2 md:flex">
        <Button className="md:px-8" onClick={() => setTransferOpen(true)}>
          Chuyển tiền
        </Button>
        <Button variant="soft" className="md:px-8" onClick={() => setEditing(null)}>
          <Plus />
          Thêm ví
        </Button>
      </div>
      {query.isLoading ? <div className="h-48 animate-pulse rounded-xl bg-muted" /> : null}
      <div className="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-2 lg:items-start">
        {groups.map((group) => (
          <section key={group.title} className="space-y-3">
            <SectionTitle title={group.title} />
            <Card className="gap-0 py-1">
              {group.wallets.map((wallet) => (
                <WalletRow
                  key={wallet.id}
                  wallet={wallet}
                  onEdit={() => setEditing(wallet)}
                  onDelete={() => setDeleting(wallet)}
                />
              ))}
            </Card>
          </section>
        ))}
      </div>
      <WalletDialog
        open={editing !== undefined}
        wallet={editing ?? null}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(undefined);
          }
        }}
      />
      <TransferDialog open={transferOpen} onOpenChange={setTransferOpen} wallets={wallets} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title="Xóa hoặc lưu trữ ví?"
        description="Nếu ví đã có giao dịch, hệ thống sẽ lưu trữ thay vì xóa hẳn."
        confirmLabel="Tiếp tục"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          const result = await archiveWalletAction(deleting.id);
          if (!result.success) {
            toast.error(result.error);
            return;
          }
          toast.success("Đã cập nhật ví");
          setDeleting(null);
          await queryClient.invalidateQueries();
        }}
      />
    </div>
  );
}

function WalletRow({
  wallet,
  onEdit,
  onDelete,
}: {
  wallet: WalletClient;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const debt = wallet.type === "credit" && wallet.currentBalance < 0;
  return (
    <div className="flex items-center pr-1 hover:bg-muted/60">
      <button
        type="button"
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-lg py-2.5 pl-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
        onClick={onEdit}
      >
        <CategoryIcon icon={wallet.icon} color={wallet.color} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem] leading-[1.375rem] font-semibold">
            {wallet.name}
          </span>
          <span className="block text-[0.8125rem] leading-[1.125rem] font-medium text-muted-foreground">
            {debt ? "Dư nợ" : WALLET_TYPE_LABEL[wallet.type]}
          </span>
        </span>
        <span
          className={
            wallet.currentBalance < 0
              ? "shrink-0 text-[0.9375rem] font-semibold text-expense"
              : "shrink-0 text-[0.9375rem] font-semibold"
          }
        >
          {formatVnd(debt ? -wallet.currentBalance : wallet.currentBalance)}
        </span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 text-muted-foreground"
            aria-label={`Tùy chọn cho ${wallet.name}`}
          >
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onSelect={onEdit}>Sửa</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            Xóa
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
