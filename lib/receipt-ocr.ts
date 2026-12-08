import { z } from "zod";
import { RECEIPT_MAX_COUNT } from "@/lib/receipt-image";

export const OCR_MODEL = "claude-haiku-5-5";
export const OCR_DAILY_LIMIT = 30;

const MERCHANT_MAX_LENGTH = 100;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export const TRANSFER_CATEGORY = {
  name: "Chuyển tiền",
  icon: "MdSwapHoriz",
  color: "#0ea5e9",
} as const;

export type ReceiptKind = "receipt" | "transfer";

/** Structured output requested from Claude. */
export const OcrOutputSchema = z.object({
  receipts: z.array(
    z.object({
      imageIndexes: z.array(z.number().int()),
      kind: z.enum(["receipt", "transfer"]),
      total: z.number().nullable(),
      date: z.string().nullable(),
      merchant: z.string().nullable(),
    }),
  ),
});

export type OcrOutput = z.infer<typeof OcrOutputSchema>;

export const extractReceiptsInputSchema = z
  .object({
    publicIds: z.array(z.string().min(1)).min(1).max(RECEIPT_MAX_COUNT),
  })
  .refine((value) => new Set(value.publicIds).size === value.publicIds.length, {
    message: "Ảnh hoá đơn không hợp lệ",
  });

export interface ExtractedReceipt {
  imageIndexes: number[];
  kind: ReceiptKind;
  total: number | null;
  occurredAt: string | null;
  merchant: string | null;
}

export interface ExtractionResult {
  receipts: ExtractedReceipt[];
  unmatchedImages: number[];
  /** Expense category for transfers; set only when a transfer was read. */
  transferCategoryId?: string | null;
}

const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?$/;

/** "YYYY-MM-DD HH:mm" or "YYYY-MM-DD" in Vietnam time → ISO (UTC); invalid → null. */
export function vnLocalToIso(value: string): string | null {
  const match = LOCAL_DATE.exec(value.trim());
  if (!match) {
    return null;
  }
  const [year, month, day, hour, minute] = match
    .slice(1)
    .map((part) => (part === undefined ? 0 : Number(part)));
  if (hour > 23 || minute > 59) {
    return null;
  }
  const utc = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return new Date(utc - VN_OFFSET_MS).toISOString();
}

export function buildOcrPrompt(imageCount: number): string {
  return [
    `Bạn nhận ${imageCount} ảnh, đánh số từ 1 đến ${imageCount} theo thứ tự ("Ảnh i" đứng ngay trước mỗi ảnh).`,
    "Đây là ảnh hoá đơn / biên lai mua hàng, hoặc ảnh chụp màn hình giao dịch chuyển khoản (app ngân hàng, ví điện tử) ở Việt Nam, đơn vị tiền là VND; dấu chấm (.) là dấu phân cách hàng nghìn.",
    "Với mỗi hoá đơn hoặc giao dịch chuyển khoản, trả về:",
    "- imageIndexes: số thứ tự các ảnh thuộc mục đó. Nhiều ảnh chụp cùng một hoá đơn (ví dụ hoá đơn dài chụp thành 2 ảnh) phải gộp vào một mục.",
    '- kind: "transfer" nếu là giao dịch chuyển khoản / chuyển tiền, "receipt" nếu là hoá đơn mua hàng.',
    "- total: với hoá đơn là số tiền khách phải trả cuối cùng (sau giảm giá, đã gồm VAT/phí); với chuyển khoản là số tiền chuyển. Số nguyên VND.",
    '- date: ngày giờ in trên hoá đơn hoặc thời gian giao dịch, dạng "YYYY-MM-DD HH:mm".',
    "- merchant: tên cửa hàng; với chuyển khoản là tên người nhận.",
    "Ảnh không phải hoá đơn hay chuyển khoản thì không đưa vào mục nào. Không đoán: thông tin không đọc được thì để null.",
  ].join("\n");
}

function normalizeTotal(total: number | null): number | null {
  if (total === null || !Number.isFinite(total)) {
    return null;
  }
  const rounded = Math.round(total);
  return rounded > 0 ? rounded : null;
}

function normalizeMerchant(merchant: string | null): string | null {
  const trimmed = merchant?.trim() ?? "";
  return trimmed ? trimmed.slice(0, MERCHANT_MAX_LENGTH) : null;
}

export function normalizeExtraction(
  raw: OcrOutput,
  imageCount: number,
): ExtractionResult {
  const claimed = new Set<number>();
  const receipts: ExtractedReceipt[] = [];
  for (const item of raw.receipts) {
    const imageIndexes = [...new Set(item.imageIndexes)].filter((index) => {
      const valid =
        Number.isInteger(index) &&
        index >= 1 &&
        index <= imageCount &&
        !claimed.has(index);
      return valid;
    });
    if (imageIndexes.length === 0) {
      continue;
    }
    imageIndexes.forEach((index) => claimed.add(index));
    receipts.push({
      imageIndexes,
      kind: item.kind === "transfer" ? "transfer" : "receipt",
      total: normalizeTotal(item.total),
      occurredAt: item.date ? vnLocalToIso(item.date) : null,
      merchant: normalizeMerchant(item.merchant),
    });
  }
  const unmatchedImages: number[] = [];
  for (let index = 1; index <= imageCount; index += 1) {
    if (!claimed.has(index)) {
      unmatchedImages.push(index);
    }
  }
  return { receipts, unmatchedImages };
}

/** Fill for the transaction form from the ticked receipts (indexes into `receipts`). */
export function combineSelected(
  receipts: ExtractedReceipt[],
  selected: number[],
): { amount: number; occurredAt: string | null; note: string; isTransfer: boolean } {
  const chosen = selected
    .map((index) => receipts[index])
    .filter((receipt): receipt is ExtractedReceipt => Boolean(receipt))
    .sort(
      (a, b) => Math.min(...a.imageIndexes) - Math.min(...b.imageIndexes),
    );
  const amount = chosen.reduce((sum, receipt) => sum + (receipt.total ?? 0), 0);
  const occurredAt =
    chosen.find((receipt) => receipt.occurredAt)?.occurredAt ?? null;
  const merchants = [
    ...new Set(
      chosen
        .map((receipt) => receipt.merchant)
        .filter((merchant): merchant is string => Boolean(merchant)),
    ),
  ];
  const isTransfer =
    chosen.length > 0 && chosen.every((receipt) => receipt.kind === "transfer");
  return { amount, occurredAt, note: merchants.join(", "), isTransfer };
}

function categoryNameKey(name: string): string {
  return name.normalize("NFC").trim().toLocaleLowerCase("vi");
}

/** The user's expense category for transfers, matched by name. */
export function findTransferCategory<T extends { name: string; kind: string }>(
  categories: T[],
): T | undefined {
  const target = categoryNameKey(TRANSFER_CATEGORY.name);
  return categories.find(
    (item) => item.kind === "expense" && categoryNameKey(item.name) === target,
  );
}

export function formatImageList(indexes: number[]): string {
  return indexes.join(", ");
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) {
    return a.getTime() === b.getTime();
  }
  return Object.is(a, b);
}

/**
 * Patch that undoes a receipt fill: each field goes back to `previous` only if
 * it still holds the value the fill wrote, so later user edits survive.
 * Fields in a `linked` group are restored together or not at all.
 */
export function undoFill<T extends Record<string, unknown>>(
  current: T,
  applied: T,
  previous: T,
  linked: ReadonlyArray<ReadonlyArray<keyof T>> = [],
): Partial<T> {
  const keys = Object.keys(previous) as (keyof T)[];
  const untouched = (key: keyof T) => sameValue(current[key], applied[key]);
  const patch: Partial<T> = {};
  for (const key of keys) {
    const group = linked.find((item) => item.includes(key)) ?? [key];
    if (group.every(untouched)) {
      patch[key] = previous[key];
    }
  }
  return patch;
}
