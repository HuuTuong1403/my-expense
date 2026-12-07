import { z } from "zod";
import { RECEIPT_MAX_COUNT } from "@/lib/receipt-image";

export const OCR_MODEL = "claude-haiku-5-5";
export const OCR_DAILY_LIMIT = 30;

const MERCHANT_MAX_LENGTH = 100;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Structured output requested from Claude. */
export const OcrOutputSchema = z.object({
  receipts: z.array(
    z.object({
      imageIndexes: z.array(z.number().int()),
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
  total: number | null;
  occurredAt: string | null;
  merchant: string | null;
}

export interface ExtractionResult {
  receipts: ExtractedReceipt[];
  unmatchedImages: number[];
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
    "Đây là ảnh hoá đơn / biên lai mua hàng ở Việt Nam, đơn vị tiền là VND; dấu chấm (.) là dấu phân cách hàng nghìn.",
    "Với mỗi hoá đơn, trả về:",
    "- imageIndexes: số thứ tự các ảnh thuộc hoá đơn đó. Nhiều ảnh chụp cùng một hoá đơn (ví dụ hoá đơn dài chụp thành 2 ảnh) phải gộp vào một mục.",
    "- total: số tiền khách phải trả cuối cùng (sau giảm giá, đã gồm VAT/phí), số nguyên VND.",
    '- date: ngày giờ in trên hoá đơn, dạng "YYYY-MM-DD HH:mm".',
    "- merchant: tên cửa hàng.",
    "Ảnh không phải hoá đơn thì không đưa vào mục nào. Không đoán: thông tin không đọc được thì để null.",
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
): { amount: number; occurredAt: string | null; note: string } {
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
  return { amount, occurredAt, note: merchants.join(", ") };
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
