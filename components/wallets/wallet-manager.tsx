"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AppIcon } from "@/components/app-icon";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { WalletDialog } from "@/components/wallets/wallet-dialog";
import { TransferDialog } from "@/components/wallets/transfer-dialog";
import { archiveWalletAction, getWalletTotals } from "@/actions/wallets";
import { formatVnd, WALLET_TYPE_LABEL } from "@/lib/format";
import type { WalletClient } from "@/types";

export function WalletManager() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["wallet-totals"], queryFn: getWalletTotals });
  const [editing, setEditing] = useState<WalletClient | null | undefined>(undefined);
  const [transferOpen, setTransferOpen] = useState(false);
  const [deleting, setDeleting] = useState<WalletClient | null>(null);

  const data = query.data;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Tài sản khả dụng</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{formatVnd(data?.totalAvailable ?? 0)}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Dư nợ thẻ tín dụng</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{formatVnd(data?.creditDebt ?? 0)}</CardContent>
        </Card>
      </div>
      <div className="flex gap-2">
        <Button onClick={() => setEditing(null)}>
          <Plus className="size-4" />
          Thêm ví
        </Button>
        <Button variant="outline" onClick={() => setTransferOpen(true)}>
          <ArrowLeftRight className="size-4" />
          Chuyển tiền
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data?.wallets.map((wallet) => (
          <Card key={wallet.id} className="cursor-pointer" onClick={() => setEditing(wallet)}>
            <CardHeader className="flex flex-row items-center gap-3">
              <div
                className="flex size-10 items-center justify-center rounded-full"
                style={{ backgroundColor: `${wallet.color}22`, color: wallet.color }}
              >
                <AppIcon name={wallet.icon} className="size-5" />
              </div>
              <div className="min-w-0">
                <CardTitle className="truncate">{wallet.name}</CardTitle>
                <Badge variant="outline">{WALLET_TYPE_LABEL[wallet.type]}</Badge>
              </div>
            </CardHeader>
            <CardContent className="flex items-center justify-between">
              <p className="text-xl font-semibold">{formatVnd(wallet.currentBalance)}</p>
              <Button
                size="sm"
                variant="ghost"
                onClick={(event) => {
                  event.stopPropagation();
                  setDeleting(wallet);
                }}
              >
                Xóa
              </Button>
            </CardContent>
          </Card>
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
      <TransferDialog open={transferOpen} onOpenChange={setTransferOpen} wallets={data?.wallets ?? []} />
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
            toast.error("Không cập nhật được ví");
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
