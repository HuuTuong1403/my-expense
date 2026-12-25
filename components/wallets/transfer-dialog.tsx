"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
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
import { transferBetweenWalletsAction } from "@/actions/wallets";
import type { WalletClient } from "@/types";

interface TransferDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  wallets: WalletClient[];
}

export function TransferDialog({
  open,
  onOpenChange,
  wallets,
}: TransferDialogProps) {
  const queryClient = useQueryClient();
  const [fromWalletId, setFromWalletId] = useState("");
  const [toWalletId, setToWalletId] = useState("");
  const [amount, setAmount] = useState<number | "">("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit() {
    setPending(true);
    const result = await transferBetweenWalletsAction({
      fromWalletId,
      toWalletId,
      amount: parseAmountInput(amount),
      occurredAt: new Date().toISOString(),
      note,
    });
    setPending(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("Đã chuyển tiền");
    await queryClient.invalidateQueries();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Chuyển tiền giữa các ví</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3">
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Ví nguồn</Label>
            <Select value={fromWalletId} onValueChange={setFromWalletId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Chọn ví nguồn" />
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
            <Label>Ví đích</Label>
            <Select value={toWalletId} onValueChange={setToWalletId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Chọn ví đích" />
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
            Chuyển
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
