"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listCategories } from "@/actions/categories";
import { createTemplateAction, updateTemplateAction } from "@/actions/templates";
import { listWallets } from "@/actions/wallets";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { CategoryTreeSelect } from "@/components/category-tree-select";
import {
  Field,
  WalletSelect,
  isNestedOverlay,
} from "@/components/transactions/transaction-single-form";
import { useDefaultWallet } from "@/components/transactions/use-default-wallet";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAction } from "@/components/use-action";
import { TEMPLATE_HOME_MAX } from "@/lib/validations/template";
import type { CategoryKind, QuickTemplateClient } from "@/types";

interface TemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: QuickTemplateClient | null;
}

export function TemplateDialog({ open, onOpenChange, template }: TemplateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        onInteractOutside={(event) => {
          if (isNestedOverlay(event.target)) {
            event.preventDefault();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{template ? "Sửa mẫu ghi nhanh" : "Thêm mẫu ghi nhanh"}</DialogTitle>
        </DialogHeader>
        <TemplateForm
          key={template?.id ?? "new"}
          template={template}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function TemplateForm({
  template,
  onClose,
}: {
  template: QuickTemplateClient | null;
  onClose: () => void;
}) {
  const { pending, run } = useAction();
  const [type, setType] = useState<CategoryKind>(template?.type ?? "expense");
  const [name, setName] = useState(template?.name ?? "");
  const [amount, setAmount] = useState<number | "">(template?.amount ?? "");
  const [categoryId, setCategoryId] = useState(template?.categoryId ?? "");
  // "" means "use the default wallet" when creating.
  const [walletId, setWalletId] = useState(template?.walletId ?? "");
  const [onHome, setOnHome] = useState(template?.onHome ?? false);

  const walletsQuery = useQuery({ queryKey: ["wallets"], queryFn: () => listWallets(false) });
  const categoriesQuery = useQuery({ queryKey: ["categories"], queryFn: listCategories });
  const wallets = useMemo(() => walletsQuery.data ?? [], [walletsQuery.data]);
  const categories = useMemo(
    () => (categoriesQuery.data ?? []).filter((item) => item.kind === type),
    [categoriesQuery.data, type],
  );
  const defaultWallet = useDefaultWallet(wallets);
  // A wallet or category that is gone counts as not chosen, so the form asks for it.
  const effectiveWalletId = wallets.some((item) => item.id === walletId)
    ? walletId
    : template
      ? ""
      : defaultWallet;
  const effectiveCategoryId = categories.some((item) => item.id === categoryId) ? categoryId : "";

  async function onSubmit() {
    const fields = {
      type,
      name,
      amount: parseAmountInput(amount),
      categoryId: effectiveCategoryId,
      walletId: effectiveWalletId,
      onHome,
    };
    const saved = await run<{ id: string }>(
      () =>
        template
          ? updateTemplateAction({ ...fields, id: template.id })
          : createTemplateAction(fields),
      "Đã lưu mẫu",
    );
    if (saved) {
      onClose();
    }
  }

  return (
    <>
      <Tabs
        value={type}
        onValueChange={(value) => {
          setType(value as CategoryKind);
          setCategoryId("");
        }}
      >
        <TabsList className="w-full">
          <TabsTrigger value="expense">Chi tiêu</TabsTrigger>
          <TabsTrigger value="income">Thu nhập</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="grid grid-cols-1 gap-3">
        <Field label="Tên">
          <Input
            value={name}
            maxLength={40}
            placeholder={type === "income" ? "Tiền thưởng" : "Cà phê"}
            aria-label="Tên"
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Số tiền">
          <AmountInput value={amount} onChange={setAmount} />
        </Field>
        <Field label="Danh mục">
          <CategoryTreeSelect
            categories={categories}
            value={effectiveCategoryId}
            onChange={setCategoryId}
          />
        </Field>
        <WalletSelect
          label="Tài khoản / Ví"
          value={effectiveWalletId}
          onChange={setWalletId}
          wallets={wallets}
        />
        <div className="flex min-h-11 items-center justify-between gap-3">
          <Label htmlFor="template-on-home" className="flex-1 flex-col items-start gap-0.5">
            <span>Hiện ở Tổng quan</span>
            <span className="text-xs font-normal text-muted-foreground">
              Tối đa {TEMPLATE_HOME_MAX} mẫu
            </span>
          </Label>
          <Switch id="template-on-home" checked={onHome} onCheckedChange={setOnHome} />
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Hủy
        </Button>
        <Button onClick={onSubmit} disabled={pending}>
          {pending ? "Đang lưu..." : "Lưu"}
        </Button>
      </DialogFooter>
    </>
  );
}
