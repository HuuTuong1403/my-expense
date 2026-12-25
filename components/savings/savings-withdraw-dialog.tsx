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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { withdrawSavingsAction } from "@/actions/savings";
import { listWallets } from "@/actions/wallets";
import { formatVnd } from "@/lib/format";
import type { SavingsAccountClient } from "@/types";

interface SavingsWithdrawDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: SavingsAccountClient | null;
}

export function SavingsWithdrawDialog({
  open,
  onOpenChange,
  account,
}: SavingsWithdrawDialogProps) {
  const queryClient = useQueryClient();
  const walletsQuery = useQuery({
    queryKey: ["wallets"],
    queryFn: () => listWallets(false),
    enabled: open,
  });
  const [toWalletId, setToWalletId] = useState("");
  const [amount, setAmount] = useState<number | "">("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setToWalletId("");
    setAmount("");
    setNote("");
  }, [open]);

  async function onSubmit() {
    if (!account) {
      return;
    }
    setPending(true);
    const result = await withdrawSavingsAction({
      id: account.id,
      toWalletId,
      amount: parseAmountInput(amount),
      note,
    });
    setPending(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("Đã rút từ sổ");
    await queryClient.invalidateQueries();
    onOpenChange(false);
  }

  const wallets = walletsQuery.data ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rút tiền — {account?.name}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3">
          <p className="text-sm text-muted-foreground">
            Số dư sổ: {formatVnd(account?.currentBalance ?? 0)}
          </p>
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Ví nhận</Label>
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
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Số tiền</Label>
            <AmountInput value={amount} onChange={setAmount} />
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Ghi chú</Label>
            <Input
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button onClick={onSubmit} disabled={pending}>
            Rút
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
