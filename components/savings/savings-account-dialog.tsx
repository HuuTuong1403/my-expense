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
import { DatePicker } from "@/components/date-picker";
import { createSavingsAccountAction } from "@/actions/savings";
import { listWallets } from "@/actions/wallets";
import { formatVnd } from "@/lib/format";

interface SavingsAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SavingsAccountDialog({
  open,
  onOpenChange,
}: SavingsAccountDialogProps) {
  const queryClient = useQueryClient();
  const walletsQuery = useQuery({
    queryKey: ["wallets"],
    queryFn: () => listWallets(false),
    enabled: open,
  });

  const [name, setName] = useState("");
  const [bankName, setBankName] = useState("");
  const [interestRate, setInterestRate] = useState("5");
  const [termMonths, setTermMonths] = useState("6");
  const [startDate, setStartDate] = useState(() => new Date());
  const [sourceWalletId, setSourceWalletId] = useState("");
  const [initialDeposit, setInitialDeposit] = useState<number | "">("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setName("");
    setBankName("");
    setInterestRate("5");
    setTermMonths("6");
    setStartDate(new Date());
    setSourceWalletId("");
    setInitialDeposit("");
    setNote("");
  }, [open]);

  async function onSubmit() {
    setPending(true);
    const result = await createSavingsAccountAction({
      name,
      bankName,
      interestRate: Number(interestRate),
      termMonths: Number(termMonths),
      startDate: startDate.toISOString(),
      sourceWalletId,
      initialDeposit: parseAmountInput(initialDeposit),
      note,
    });
    setPending(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("Đã tạo sổ tiết kiệm");
    await queryClient.invalidateQueries();
    onOpenChange(false);
  }

  const wallets = walletsQuery.data ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Mở sổ tiết kiệm</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3">
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Tên sổ</Label>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="VD: Tiết kiệm 6 tháng"
            />
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Ngân hàng</Label>
            <Input
              value={bankName}
              onChange={(event) => setBankName(event.target.value)}
              placeholder="VD: Vietcombank"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid grid-cols-1 gap-1.5">
              <Label>Lãi suất (%/năm)</Label>
              <Input
                type="number"
                step="0.1"
                min={0}
                value={interestRate}
                onChange={(event) => setInterestRate(event.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              <Label>Kỳ hạn (tháng)</Label>
              <Input
                type="number"
                min={1}
                max={120}
                value={termMonths}
                onChange={(event) => setTermMonths(event.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Ngày gửi</Label>
            <DatePicker value={startDate} onChange={setStartDate} />
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Số tiền gửi ban đầu</Label>
            <AmountInput value={initialDeposit} onChange={setInitialDeposit} />
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            <Label>Ví nguồn {parseAmountInput(initialDeposit) > 0 ? "" : "(nếu gửi)"}</Label>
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
            Tạo sổ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
