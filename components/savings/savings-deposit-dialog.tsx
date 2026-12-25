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
import { depositSavingsAction } from "@/actions/savings";
import { listWallets } from "@/actions/wallets";
import { formatVnd } from "@/lib/format";
import type { SavingsAccountClient } from "@/types";

interface SavingsDepositDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: SavingsAccountClient | null;
}

export function SavingsDepositDialog({
  open,
  onOpenChange,
  account,
}: SavingsDepositDialogProps) {
  const queryClient = useQueryClient();
  const walletsQuery = useQuery({
    queryKey: ["wallets"],
    queryFn: () => listWallets(false),
    enabled: open,
  });
  const [sourceWalletId, setSourceWalletId] = useState("");
  const [amount, setAmount] = useState<number | "">("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setSourceWalletId("");
    setAmount("");
    setNote("");
  }, [open]);

  async function onSubmit() {
    if (!account) {
      return;
    }
    setPending(true);
    const result = await depositSavingsAction({
      id: account.id,
      sourceWalletId,
      amount: parseAmountInput(amount),
      note,
    });
    setPending(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("Đã gửi thêm vào sổ");
    await queryClient.invalidateQueries();
    onOpenChange(false);
  }

  const wallets = walletsQuery.data ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Gửi thêm — {account?.name}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3">
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Ví nguồn</Label>
            <Select value={sourceWalletId} onValueChange={setSourceWalletId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Chọn ví nguồn" />
              </SelectTrigger>
              <SelectContent>
                {wallets.map((wallet) => (
                  <SelectItem key={wallet.id} value={wallet.id}>
                    {wallet.name} ({formatVnd(wallet.currentBalance)})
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
            Gửi thêm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
