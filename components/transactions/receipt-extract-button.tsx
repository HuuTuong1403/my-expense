"use client";

import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { extractReceiptsAction } from "@/actions/receipt-ocr";
import { formatTime, formatVnd, formatWeekdayDate } from "@/lib/format";
import { receiptThumbUrl, type ReceiptImage } from "@/lib/receipt-image";
import {
  combineSelected,
  defaultSelection,
  formatImageList,
  toggleSelection,
  type ExtractionResult,
  type ReceiptKind,
} from "@/lib/receipt-ocr";
import { cn } from "@/lib/utils";

export interface ReceiptFill {
  amount: number;
  occurredAt: string | null;
  note: string;
  count: number;
  /** Money received: the transaction becomes income. */
  income: boolean;
  /** "Chuyển tiền" / "Hóa đơn" / income "Ngân hàng" when every ticked item is
   *  that kind of transfer. */
  categoryId: string | null;
}

const KIND_LABEL: Record<ReceiptKind, string | null> = {
  receipt: null,
  utility: "Thanh toán hoá đơn",
  transfer: "Chuyển khoản",
  received: "Nhận tiền",
};

const UNKNOWN_NAME: Record<ReceiptKind, string> = {
  receipt: "Không rõ cửa hàng",
  utility: "Không rõ người nhận",
  transfer: "Không rõ người nhận",
  received: "Không rõ người chuyển",
};

interface ReceiptExtractButtonProps {
  loading: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/** Trigger only; state and result dialog live in useReceiptExtraction. */
export function ReceiptExtractButton({
  loading,
  disabled,
  onClick,
}: ReceiptExtractButtonProps) {
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={disabled || loading}
      onClick={onClick}
    >
      {loading ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <Sparkles className="size-4" />
      )}
      {loading ? "Đang đọc..." : "Đọc hoá đơn"}
    </Button>
  );
}

export interface ReceiptExtraction {
  loading: boolean;
  read: (receipts: ReceiptImage[]) => void;
  /** Result dialog: render it outside any popover so closing that popover
   *  does not drop a read in progress or its result. */
  dialog: ReactNode;
}

export function useReceiptExtraction(
  onApply: (fill: ReceiptFill) => void,
): ReceiptExtraction {
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [open, setOpen] = useState(false);
  // Images as they were when read: the result's 1-based indexes refer to them.
  const [images, setImages] = useState<ReceiptImage[]>([]);

  async function read(snapshot: ReceiptImage[]) {
    if (snapshot.length === 0) {
      return;
    }
    setLoading(true);
    try {
      const response = await extractReceiptsAction({
        publicIds: snapshot.map((image) => image.publicId),
      });
      if (!response.success) {
        toast.error(response.error);
        return;
      }
      if (!response.data || response.data.receipts.length === 0) {
        toast("Không tìm thấy hoá đơn trong ảnh");
        return;
      }
      const data = response.data;
      if (data.categoryIds) {
        // The category may have just been created for this user.
        void queryClient.invalidateQueries({ queryKey: ["categories"] });
      }
      setImages(snapshot);
      setResult(data);
      setSelected(defaultSelection(data.receipts));
      setOpen(true);
    } catch (error) {
      console.error(error);
      toast.error("Không đọc được hoá đơn, thử lại");
    } finally {
      setLoading(false);
    }
  }

  const fill = result ? combineSelected(result.receipts, selected) : null;

  const dialog = (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg" data-receipt-ocr-dialog="">
          <DialogHeader>
            <DialogTitle>Kết quả đọc hoá đơn</DialogTitle>
            <DialogDescription>
              Chọn hoá đơn để cộng vào giao dịch. Kiểm tra lại trước khi lưu.
            </DialogDescription>
          </DialogHeader>
          {result ? (
            <div className="flex min-w-0 flex-col gap-2">
              {result.receipts.map((receipt, index) => {
                const readable = receipt.total !== null;
                const checked = selected.includes(index);
                return (
                  <label
                    key={receipt.imageIndexes.join("-")}
                    className={cn(
                      "flex items-center gap-3 rounded-md border p-2",
                      readable ? "cursor-pointer" : "opacity-60",
                    )}
                  >
                    <Checkbox
                      checked={checked}
                      disabled={!readable}
                      onCheckedChange={(value) =>
                        setSelected((current) =>
                          toggleSelection(
                            result.receipts,
                            current,
                            index,
                            value === true,
                          ),
                        )
                      }
                      aria-label={`Chọn hoá đơn ${index + 1}`}
                    />
                    <div className="flex shrink-0 gap-1">
                      {receipt.imageIndexes.map((imageIndex) => {
                        const image = images[imageIndex - 1];
                        return image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={imageIndex}
                            src={receiptThumbUrl(image.url)}
                            alt={`Ảnh ${imageIndex}`}
                            className="size-10 rounded object-cover"
                          />
                        ) : null;
                      })}
                    </div>
                    <div className="min-w-0 flex-1 text-sm">
                      <div className="flex min-w-0 items-center gap-1.5">
                        {KIND_LABEL[receipt.kind] ? (
                          <Badge variant="secondary" className="shrink-0">
                            {KIND_LABEL[receipt.kind]}
                          </Badge>
                        ) : null}
                        <p className="truncate font-medium">
                          {receipt.merchant ?? UNKNOWN_NAME[receipt.kind]}
                        </p>
                      </div>
                      {receipt.occurredAt ? (
                        <p className="text-xs text-muted-foreground">
                          {formatWeekdayDate(receipt.occurredAt)} ·{" "}
                          {formatTime(receipt.occurredAt)}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">
                      {readable
                        ? formatVnd(receipt.total ?? 0)
                        : "Không đọc được số tiền"}
                    </span>
                  </label>
                );
              })}
              {result.unmatchedImages.length > 0 ? (
                <p className="text-xs text-muted-foreground">
                  Ảnh {formatImageList(result.unmatchedImages)} không phải hoá đơn
                </p>
              ) : null}
            </div>
          ) : null}
          <DialogFooter className="items-center sm:justify-between">
            <span className="text-sm font-semibold">
              Tổng: {formatVnd(fill?.amount ?? 0)}
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Huỷ
              </Button>
              <Button
                type="button"
                disabled={!fill || selected.length === 0}
                onClick={() => {
                  if (!fill) {
                    return;
                  }
                  const { kind, ...values } = fill;
                  onApply({
                    ...values,
                    count: selected.length,
                    income: kind === "received",
                    categoryId:
                      kind && kind !== "receipt"
                        ? (result?.categoryIds?.[kind] ?? null)
                        : null,
                  });
                  setOpen(false);
                }}
              >
                Điền vào giao dịch
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
  );

  return {
    loading,
    read: (receipts) => void read(receipts),
    dialog,
  };
}
