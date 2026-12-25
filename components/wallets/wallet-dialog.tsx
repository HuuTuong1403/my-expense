"use client";

import { useEffect, useState } from "react";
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
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { IconPicker } from "@/components/icon-picker";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { createWalletAction, updateWalletAction } from "@/actions/wallets";
import { SPENDING_WALLET_TYPE_LABEL } from "@/lib/format";
import type { WalletClient, WalletType } from "@/types";

interface WalletDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  wallet?: WalletClient | null;
}

export function WalletDialog({
  open,
  onOpenChange,
  wallet,
}: WalletDialogProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [type, setType] = useState<WalletType>("cash");
  const [icon, setIcon] = useState("MdAccountBalanceWallet");
  const [color, setColor] = useState("#0ea5e9");
  const [initialBalance, setInitialBalance] = useState<number | "">(0);
  const [includeInTotal, setIncludeInTotal] = useState(true);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setName(wallet?.name ?? "");
    setType(wallet?.type ?? "cash");
    setIcon(wallet?.icon ?? "MdAccountBalanceWallet");
    setColor(wallet?.color ?? "#0ea5e9");
    setInitialBalance(wallet?.initialBalance ?? 0);
    setIncludeInTotal(wallet?.includeInTotal ?? wallet?.type !== "credit");
  }, [wallet, open]);

  async function onSubmit() {
    setPending(true);
    const payload = {
      id: wallet?.id,
      name,
      type,
      icon,
      color,
      initialBalance: parseAmountInput(initialBalance),
      includeInTotal: type === "credit" ? includeInTotal : includeInTotal,
    };
    const result = wallet
      ? await updateWalletAction(payload)
      : await createWalletAction(payload);
    setPending(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success(wallet ? "Đã cập nhật ví" : "Đã thêm ví");
    await queryClient.invalidateQueries();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>{wallet ? "Sửa ví" : "Thêm ví"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label>Tên ví</Label>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Loại</Label>
            <Select
              value={type}
              onValueChange={(value) => {
                const next = value as WalletType;
                setType(next);
                if (next === "credit") {
                  setIncludeInTotal(false);
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(SPENDING_WALLET_TYPE_LABEL).map(([key, label]) => (
                  <SelectItem key={key} value={key}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label>Số dư ban đầu</Label>
            <AmountInput value={initialBalance} onChange={setInitialBalance} />
          </div>
          <div className="flex items-center justify-between rounded-lg border px-3 py-2">
            <Label>Tính vào tài sản khả dụng</Label>
            <Switch
              checked={includeInTotal}
              onCheckedChange={setIncludeInTotal}
            />
          </div>
          <IconPicker
            icon={icon}
            color={color}
            onIconChange={setIcon}
            onColorChange={setColor}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button onClick={onSubmit} disabled={pending}>
            Lưu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
