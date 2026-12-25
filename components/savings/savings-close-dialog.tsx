"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  closeSavingsAccountAction,
  previewCloseInterestAction,
} from "@/actions/savings";
import { listWallets } from "@/actions/wallets";
import { formatVnd } from "@/lib/format";
import type { SavingsAccountClient } from "@/types";

interface SavingsCloseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: SavingsAccountClient | null;
}

export function SavingsCloseDialog({
  open,
  onOpenChange,
  account,
}: SavingsCloseDialogProps) {
  const queryClient = useQueryClient();
  const walletsQuery = useQuery({
    queryKey: ["wallets"],
    queryFn: () => listWallets(false),
    enabled: open,
  });
  const previewQuery = useQuery({
    queryKey: ["savings-close-preview", account?.id],
    enabled: open && Boolean(account?.id),
    queryFn: async () => {
      if (!account) {
        throw new Error("Missing account");
      }
      const result = await previewCloseInterestAction(account.id);
      if (!result.success) {
        throw new Error(result.error);
      }
      return result.data;
    },
  });

  const [toWalletId, setToWalletId] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setToWalletId("");
  }, [open]);

  async function onSubmit() {
    if (!account) {
      return;
    }
    setPending(true);
    const result = await closeSavingsAccountAction({
      id: account.id,
      toWalletId,
    });
    setPending(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success(
      `Đã tất toán — nhận ${formatVnd(result.data?.total ?? 0)}`,
    );
    await queryClient.invalidateQueries();
    onOpenChange(false);
  }

  const wallets = walletsQuery.data ?? [];
  const preview = previewQuery.data;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tất toán — {account?.name}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3">
          <div className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
            <p>Gốc: {formatVnd(preview?.principal ?? account?.currentBalance ?? 0)}</p>
            <p>Lãi ước tính: {formatVnd(preview?.interest ?? 0)}</p>
            <p className="font-semibold">
              Tổng nhận: {formatVnd(preview?.total ?? account?.currentBalance ?? 0)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Tất toán trước hạn tính lãi theo số ngày thực gửi.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Ví nhận tiền</Label>
            <Select value={toWalletId} onValueChange={setToWalletId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Chọn ví nhận" />
              </SelectTrigger>
              <SelectContent>
                {wallets.map((wallet) => (
                  <SelectItem key={wallet.id} value={wallet.id}>
                    {wallet.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button onClick={onSubmit} disabled={pending || !toWalletId}>
            Tất toán
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
