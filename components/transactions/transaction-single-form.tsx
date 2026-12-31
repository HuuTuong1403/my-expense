"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, Camera, Ellipsis, Pencil, Sparkles, Wallet } from "lucide-react";
import { toast } from "sonner";
import type { TransactionPrefill } from "@/components/layout/add-transaction-context";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { listWallets } from "@/actions/wallets";
import { listCategories } from "@/actions/categories";
import {
  createTransactionAction,
  updateTransactionAction,
} from "@/actions/transactions";
import { CategoryTreeSelect } from "@/components/category-tree-select";
import { CategoryIcon } from "@/components/category-icon";
import { AmountKeypad } from "@/components/transactions/amount-keypad";
import { AmountInput, parseAmountInput } from "@/components/amount-input";
import { DatePicker } from "@/components/date-picker";
import { ImageUpload } from "@/components/image-upload";
import { gridCategories } from "@/lib/category-grid";
import { localDateToKey } from "@/lib/date-range";
import { formatVnd } from "@/lib/format";
import { keypadText, keypadValue, pressKey, type KeypadKey } from "@/lib/keypad";
import { cn } from "@/lib/utils";
import {
  ReceiptExtractButton,
  useReceiptExtraction,
  type ReceiptFill,
} from "@/components/transactions/receipt-extract-button";
import { undoFill } from "@/lib/receipt-ocr";
import {
  TimeInput,
  applyDatePart,
  applyTimePart,
  formatTime24,
} from "@/components/time-input";
import {
  rememberLastWallet,
  useDefaultWallet,
} from "@/components/transactions/use-default-wallet";
import { useCategoryHints } from "@/components/transactions/use-category-hint";
import {
  categoryKindMatches,
  hintFor,
  nextCategoryState,
  type CategorySource,
} from "@/lib/category-hint";
import type { ReceiptImage } from "@/lib/receipt-image";
import type { TransactionClient, TransactionType } from "@/types";

const GRID_SIZE = 7;
/** Physical keys that work like the on-screen keypad. */
const KEYBOARD: Record<string, KeypadKey> = {
  Backspace: "back",
  "+": "+",
  "-": "−",
  "*": "×",
  "/": "÷",
};

type FormType = Exclude<TransactionType, "debt">;

interface TransactionSingleFormProps {
  transaction?: TransactionClient | null;
  /** Starting values of a new transaction. */
  prefill?: TransactionPrefill | null;
  onDone: () => void;
}

export function TransactionSingleForm({
  transaction,
  prefill,
  onDone,
}: TransactionSingleFormProps) {
  const queryClient = useQueryClient();
  const initial = transaction ?? prefill;
  // Debt transactions are only changed on the debts page.
  const [type, setType] = useState<FormType>(
    (initial?.type ?? "expense") as FormType,
  );
  const [amount, setAmount] = useState<number | "">(
    initial ? initial.amount : "",
  );
  // "" means "use the default wallet" when creating.
  const [walletId, setWalletId] = useState(initial?.walletId ?? "");
  const [fromWalletId, setFromWalletId] = useState(
    transaction?.fromWalletId ?? "",
  );
  const [toWalletId, setToWalletId] = useState(transaction?.toWalletId ?? "");
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  const [categorySource, setCategorySource] = useState<CategorySource>(
    initial?.categoryId ? "user" : null,
  );
  const [occurredAt, setOccurredAt] = useState(
    () => new Date(transaction?.occurredAt ?? Date.now()),
  );
  const [note, setNote] = useState(initial?.note ?? "");
  const [receipts, setReceipts] = useState<ReceiptImage[]>(
    () => transaction?.receipts ?? [],
  );
  const [pending, setPending] = useState(false);
  const [uploading, setUploading] = useState(false);
  // Phones show one thing under the categories: the keypad, the note or the
  // receipts. From sm up all fields are visible and the keypad is not used.
  const [panel, setPanel] = useState<"keypad" | "note" | "receipts">(
    transaction ? "note" : "keypad",
  );
  const [draft, setDraft] = useState("");
  // A prefilled amount is there to be changed: the first digit replaces it.
  const [replaceAmount, setReplaceAmount] = useState(Boolean(prefill));
  const [dateTouched, setDateTouched] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const keypadRef = useRef<HTMLDivElement>(null);

  const walletsQuery = useQuery({
    queryKey: ["wallets"],
    queryFn: () => listWallets(false),
  });
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
  });
  const wallets = useMemo(() => walletsQuery.data ?? [], [walletsQuery.data]);
  const allCategories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );
  const hints = useCategoryHints();
  const defaultWallet = useDefaultWallet(wallets);
  const isEdit = Boolean(transaction);
  const effectiveWalletId = walletId || (isEdit ? "" : defaultWallet);
  const effectiveFromWalletId = fromWalletId || (isEdit ? "" : defaultWallet);

  const categories = useMemo(
    () =>
      allCategories.filter(
        (item) => item.kind === (type === "income" ? "income" : "expense"),
      ),
    [allCategories, type],
  );

  // Latest values for the undo toast, which runs after later edits.
  const fillFields = { type, amount, occurredAt, note, categoryId, categorySource };
  const fillFieldsRef = useRef(fillFields);
  useEffect(() => {
    fillFieldsRef.current = fillFields;
  });

  function applyExtraction(fill: ReceiptFill) {
    const previous = fillFields;
    // Money received turns an expense into income; a wallet transfer stays.
    const nextType: FormType =
      fill.income && type === "expense" ? "income" : type;
    if (nextType !== type) {
      setType(nextType);
    }
    // A transfer screenshot picks its category as if the user chose it, so
    // later amount edits do not swap it for a hint.
    const transferCategory =
      nextType === (fill.income ? "income" : "expense") && fill.categoryId
        ? { categoryId: fill.categoryId, source: "user" as const }
        : null;
    if (transferCategory) {
      setCategoryId(transferCategory.categoryId);
      setCategorySource(transferCategory.source);
    }
    const nextCategory = transferCategory ?? applyHint(nextType, fill.amount);
    const applied = {
      type: nextType,
      amount: fill.amount as number | "",
      occurredAt: fill.occurredAt ? new Date(fill.occurredAt) : occurredAt,
      note: note.trim() === "" ? fill.note : note,
      categoryId: nextCategory?.categoryId ?? categoryId,
      categorySource: nextCategory?.source ?? categorySource,
    };
    setAmount(applied.amount);
    setOccurredAt(applied.occurredAt);
    setNote(applied.note);
    toast.success(`Đã điền ${formatVnd(fill.amount)} từ ${fill.count} hoá đơn`, {
      // A new read replaces the previous toast and its (older) undo.
      id: "receipt-ocr-fill",
      action: {
        label: "Hoàn tác",
        onClick: () => {
          const patch = undoFill(fillFieldsRef.current, applied, previous, [
            ["type", "categoryId", "categorySource"],
          ]);
          if ("type" in patch) setType(previous.type);
          if ("amount" in patch) setAmount(previous.amount);
          if ("occurredAt" in patch) setOccurredAt(previous.occurredAt);
          if ("note" in patch) setNote(previous.note);
          if ("categoryId" in patch) {
            setCategoryId(previous.categoryId);
            setCategorySource(previous.categorySource);
          }
        },
      },
    });
  }

  const extraction = useReceiptExtraction(applyExtraction);

  function applyHint(nextType: FormType, nextAmount: number | "") {
    if (nextType === "transfer") {
      return null;
    }
    const next = nextCategoryState({
      hint: hintFor(hints, nextType, nextAmount),
      categoryId,
      source: categorySource,
      categoryKindMatches: categoryKindMatches(
        allCategories,
        categoryId,
        nextType,
      ),
    });
    setCategoryId(next.categoryId);
    setCategorySource(next.source);
    return next;
  }

  function changeAmount(next: number | "") {
    setAmount(next);
    applyHint(type, next);
  }

  function onKeypad(key: KeypadKey) {
    const current = replaceAmount && /^\d+$/.test(key) ? "" : keypadText(draft, amount);
    const next = pressKey(current, key);
    setReplaceAmount(false);
    setDraft(next);
    changeAmount(keypadValue(next));
  }

  /** Ready for the next entry with the same type, wallet and chosen day. */
  function startNext() {
    setAmount("");
    setDraft("");
    setCategoryId("");
    setCategorySource(null);
    setNote("");
    setReceipts([]);
    setToWalletId("");
    setPanel("keypad");
    if (!dateTouched) {
      setOccurredAt(new Date());
    }
  }

  async function onSubmit(addAnother = false) {
    setPending(true);
    const payload = {
      id: transaction?.id,
      type,
      amount: parseAmountInput(amount),
      walletId: type === "transfer" ? null : effectiveWalletId,
      fromWalletId: type === "transfer" ? effectiveFromWalletId : null,
      toWalletId: type === "transfer" ? toWalletId : null,
      categoryId: type === "transfer" ? null : categoryId,
      occurredAt: new Date(occurredAt).toISOString(),
      note,
      receipts,
    };
    const result = transaction
      ? await updateTransactionAction(payload)
      : await createTransactionAction(payload);
    if (!result.success) {
      setPending(false);
      toast.error(result.error);
      return;
    }
    rememberLastWallet(
      type === "transfer" ? effectiveFromWalletId : effectiveWalletId,
    );
    toast.success(transaction ? "Đã cập nhật giao dịch" : "Đã thêm giao dịch");
    if (addAnother) {
      startNext();
      setPending(false);
      void queryClient.invalidateQueries();
      return;
    }
    await queryClient.invalidateQueries();
    onDone();
  }

  const tiles = gridCategories(categories, categoryId, GRID_SIZE);
  const typed = keypadText(draft, amount);
  const amountColor =
    type === "income" ? "text-income" : type === "expense" ? "text-expense" : "text-foreground";
  const isToday = localDateToKey(occurredAt) === localDateToKey(new Date());
  const day = String(occurredAt.getDate()).padStart(2, "0");
  const month = String(occurredAt.getMonth() + 1).padStart(2, "0");
  const chipClass = "h-11 rounded-full px-4 text-[0.8125rem] font-medium";

  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-4 [@media(max-height:700px)]:gap-2.5"
      onKeyDown={(event) => {
        const key = /^\d$/.test(event.key) ? (event.key as KeypadKey) : KEYBOARD[event.key];
        const inField = (event.target as Element).closest(
          "input, textarea, [role=combobox], [role=dialog] [role=dialog]",
        );
        if (!key || inField || event.ctrlKey || event.metaKey || !keypadRef.current?.offsetParent) {
          return;
        }
        event.preventDefault();
        onKeypad(key);
      }}
    >
      <Tabs
        value={type}
        onValueChange={(value) => {
          const nextType = value as FormType;
          setType(nextType);
          applyHint(nextType, amount);
        }}
      >
        <TabsList className="w-full">
          <TabsTrigger value="expense">Chi tiêu</TabsTrigger>
          <TabsTrigger value="income">Thu nhập</TabsTrigger>
          <TabsTrigger value="transfer">Chuyển ví</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-4 px-1 max-sm:overflow-y-auto sm:flex-none [@media(max-height:700px)]:gap-2.5">
        <button
          type="button"
          aria-label={`Số tiền: ${formatVnd(parseAmountInput(amount))}. Chạm để nhập`}
          className="my-auto flex shrink-0 flex-col items-center rounded-xl py-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:hidden"
          onClick={() => setPanel("keypad")}
        >
          <span className="h-[1.125rem] max-w-full truncate text-[0.8125rem] font-medium text-muted-foreground">
            {typed.includes(" ") ? typed : ""}
          </span>
          <span
            className={cn(
              "leading-11 font-bold",
              parseAmountInput(amount) >= 1_000_000_000 ? "text-[1.75rem]" : "text-4xl",
              amountColor,
              amount === "" && "opacity-45",
            )}
          >
            {formatVnd(parseAmountInput(amount))}
          </span>
        </button>
        <div className="hidden sm:block" data-amount-field>
          <AmountInput
            value={amount}
            onChange={changeAmount}
            ariaLabel="Số tiền"
            inputClassName={cn(
              "h-16 text-center text-3xl font-bold md:h-16 md:text-3xl",
              amountColor,
            )}
          />
        </div>

        {type === "transfer" ? (
          <div className="grid grid-cols-1 shrink-0 gap-3 sm:grid-cols-2">
            <WalletSelect
              label="Từ ví"
              value={effectiveFromWalletId}
              onChange={setFromWalletId}
              wallets={wallets}
            />
            <WalletSelect
              label="Đến ví"
              value={toWalletId}
              onChange={setToWalletId}
              wallets={wallets}
            />
          </div>
        ) : (
          <div
            className="grid shrink-0 grid-cols-4 gap-x-1.5 gap-y-1"
            role="group"
            aria-label="Danh mục"
          >
            {tiles.map((item) => {
              const selected = item.id === categoryId;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  className={cn(tileClass, selected && "border-primary bg-primary-soft")}
                  onClick={() => {
                    setCategoryId(item.id);
                    setCategorySource("user");
                  }}
                >
                  <CategoryIcon icon={item.icon} color={item.color} className="size-10 text-xl [@media(max-height:700px)]:size-8" />
                  <span className="w-full truncate">{item.name}</span>
                  {selected && categorySource === "auto" ? (
                    <span className="absolute top-1.5 right-1.5">
                      <AutoBadge />
                    </span>
                  ) : null}
                </button>
              );
            })}
            <CategoryTreeSelect
              categories={categories}
              value={categoryId}
              onChange={(next) => {
                setCategoryId(next);
                setCategorySource("user");
              }}
              trigger={
                <button type="button" className={tileClass} aria-label="Tất cả danh mục">
                  <span className="flex size-10 items-center [@media(max-height:700px)]:size-8 justify-center rounded-full bg-muted text-muted-foreground">
                    <Ellipsis className="size-5" />
                  </span>
                  <span>Tất cả</span>
                </button>
              }
            />
          </div>
        )}
      </div>

      {/* Outside the scrolling part, so wallet and date stay visible on short screens. */}
      <div className="flex shrink-0 gap-2">
        {type === "transfer" ? null : (
          <Select value={effectiveWalletId} onValueChange={setWalletId}>
            <SelectTrigger
              aria-label="Ví"
              className={cn(
                chipClass,
                "min-w-0 flex-1 px-3 max-sm:justify-center data-[size=default]:h-11 sm:flex-none sm:px-4 max-sm:[&>svg:last-child]:hidden",
              )}
            >
              <Wallet className="text-primary max-[370px]:hidden" />
              <SelectValue placeholder="Chọn ví" />
            </SelectTrigger>
            <SelectContent position="popper" align="start">
              {wallets.map((wallet) => (
                <SelectItem key={wallet.id} value={wallet.id}>
                  {wallet.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <DatePicker
          value={occurredAt}
          onChange={(date) => {
            setOccurredAt(applyDatePart(occurredAt, date));
            setDateTouched(true);
          }}
          trigger={
            <Button
              variant="outline"
              className={cn(chipClass, "gap-1.5 px-3 sm:px-4", type === "transfer" && "flex-1 sm:flex-none")}
            >
              <Calendar className="text-primary max-sm:hidden" />
              <span>
                {isToday ? "Hôm nay" : `${day}/${month}`}, {formatTime24(occurredAt)}
              </span>
            </Button>
          }
          footer={
            <div className="flex items-center justify-between gap-3 border-t p-3">
              <Label>Giờ</Label>
              <TimeInput
                value={formatTime24(occurredAt)}
                onChange={(time) => {
                  setOccurredAt(applyTimePart(occurredAt, time));
                  setDateTouched(true);
                }}
              />
            </div>
          }
        />
        <Button
          variant={panel === "note" || note ? "soft" : "outline"}
          size="icon"
          className="text-primary sm:hidden"
          aria-label="Ghi chú"
          aria-pressed={panel === "note"}
          onClick={() => {
            if (panel === "note") {
              setPanel("keypad");
              return;
            }
            // Focus within the tap, or iOS does not open its keyboard.
            flushSync(() => setPanel("note"));
            noteRef.current?.focus();
          }}
        >
          <Pencil />
        </Button>
        <Button
          variant={panel === "receipts" || receipts.length > 0 ? "soft" : "outline"}
          size="icon"
          className="relative text-primary sm:hidden"
          aria-label={receipts.length > 0 ? `Ảnh hoá đơn (${receipts.length})` : "Ảnh hoá đơn"}
          aria-pressed={panel === "receipts"}
          onClick={() => setPanel(panel === "receipts" ? "keypad" : "receipts")}
        >
          <Camera />
          {receipts.length > 0 ? (
            <span className="absolute -top-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
              {receipts.length}
            </span>
          ) : null}
        </Button>
      </div>

      <div className={cn("shrink-0", panel !== "note" && "max-sm:hidden")}>
        <Field label="Ghi chú">
          <Textarea
            ref={noteRef}
            value={note}
            aria-label="Ghi chú"
            onChange={(event) => setNote(event.target.value)}
            rows={2}
          />
        </Field>
      </div>
      {/* Stays mounted while hidden: leaving it would cancel an upload. */}
      <div className={cn(
          "shrink-0 max-sm:max-h-[40dvh] max-sm:overflow-y-auto",
          panel !== "receipts" && "max-sm:hidden",
        )}>
        <Field label="Hóa đơn">
          <ImageUpload
            value={receipts}
            onChange={setReceipts}
            onUploadingChange={setUploading}
            footer={
              type === "transfer" || receipts.length === 0 ? null : (
                <ReceiptExtractButton
                  loading={extraction.loading}
                  disabled={uploading}
                  onClick={() => extraction.read(receipts)}
                />
              )
            }
          />
          {extraction.dialog}
        </Field>
      </div>

      <div ref={keypadRef} className={cn("sm:hidden", panel !== "keypad" && "hidden")}>
        <AmountKeypad onPress={onKeypad} />
      </div>
      <div className="flex shrink-0 gap-2">
        {isEdit ? null : (
          <Button
            variant="soft"
            className="flex-1"
            onClick={() => void onSubmit(true)}
            disabled={pending || uploading}
          >
            Lưu & thêm
          </Button>
        )}
        <Button
          className="flex-1"
          onClick={() => void onSubmit()}
          disabled={pending || uploading}
        >
          {pending ? "Đang lưu..." : "Lưu"}
        </Button>
      </div>
    </div>
  );
}

const tileClass =
  "relative flex h-[4.5rem] [@media(max-height:700px)]:h-15 min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-transparent px-1 text-center text-xs leading-4 font-medium transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50";

export function AutoBadge() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Sparkles className="size-3.5 text-warning" aria-label="Tự chọn theo số tiền" />
      </TooltipTrigger>
      <TooltipContent>Tự chọn theo số tiền</TooltipContent>
    </Tooltip>
  );
}

export function isNestedOverlay(target: EventTarget | null) {
  return (
    target instanceof Element &&
    Boolean(
      target.closest("[data-slot=popover-content], [data-slot=select-content]"),
    )
  );
}

export function Field({
  label,
  adornment,
  children,
}: {
  label: string;
  adornment?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-1.5">
      <Label className="flex items-center gap-1.5">
        {label}
        {adornment}
      </Label>
      {children}
    </div>
  );
}

export function WalletSelect({
  label,
  value,
  onChange,
  wallets,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  wallets: { id: string; name: string }[];
}) {
  return (
    <Field label={label}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Chọn ví" />
        </SelectTrigger>
        <SelectContent>
          {wallets.map((wallet) => (
            <SelectItem key={wallet.id} value={wallet.id}>
              {wallet.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
