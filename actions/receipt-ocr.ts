"use server";

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import mongoose from "mongoose";
import { isOwnedReceipt, receiptUrlFor } from "@/lib/cloudinary";
import { toVnDateKey } from "@/lib/date-range";
import { isDuplicateKeyError, upsertWithDuplicateRetry } from "@/lib/mongo-errors";
import { receiptDisplayUrl } from "@/lib/receipt-image";
import {
  OCR_DAILY_LIMIT,
  KIND_CATEGORY,
  OCR_MODEL,
  OcrOutputSchema,
  buildOcrPrompt,
  extractReceiptsInputSchema,
  normalizeExtraction,
  type CategorizedKind,
  type ExtractionResult,
} from "@/lib/receipt-ocr";
import { ensureExpenseCategory } from "@/lib/seed-defaults";
import { fail, ok, requireUserId } from "@/lib/session";
import { ReceiptOcrUsage } from "@/models/receipt-ocr-usage";
import type { ActionResult } from "@/types";

/** Reads amounts, dates and merchants from a transaction's receipt images. */
export async function extractReceiptsAction(
  input: unknown,
): Promise<ActionResult<ExtractionResult>> {
  const parsed = extractReceiptsInputSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Ảnh hoá đơn không hợp lệ");
  }
  const { publicIds } = parsed.data;

  const userId = await requireUserId();
  let urls: string[];
  try {
    if (!publicIds.every((publicId) => isOwnedReceipt(userId, { url: "x", publicId }))) {
      return fail("Ảnh hoá đơn không hợp lệ");
    }
    urls = publicIds.map((publicId) => receiptDisplayUrl(receiptUrlFor(publicId)));
  } catch {
    return fail("Chưa cấu hình Cloudinary");
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return fail("Chưa cấu hình đọc hoá đơn");
  }

  // Reserve one read atomically: the filter stops matching at the limit, the
  // upsert then collides with the unique { userId, day } index.
  const usageKey = {
    userId: new mongoose.Types.ObjectId(userId),
    day: toVnDateKey(new Date()),
  };
  try {
    await upsertWithDuplicateRetry(() =>
      ReceiptOcrUsage.findOneAndUpdate(
        { ...usageKey, count: { $lt: OCR_DAILY_LIMIT } },
        { $inc: { count: 1 } },
        { upsert: true, new: true },
      ),
    );
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return fail("Đã hết lượt đọc hoá đơn hôm nay");
    }
    console.error(error);
    return fail("Không đọc được hoá đơn, thử lại");
  }

  try {
    const client = new Anthropic();
    const content: Anthropic.ContentBlockParam[] = urls.flatMap((url, index) => [
      { type: "text" as const, text: `Ảnh ${index + 1}` },
      { type: "image" as const, source: { type: "url" as const, url } },
    ]);
    content.push({ type: "text", text: buildOcrPrompt(urls.length) });

    const response = await client.messages.parse({
      model: OCR_MODEL,
      max_tokens: 4096,
      messages: [{ role: "user", content }],
      output_config: { format: zodOutputFormat(OcrOutputSchema) },
    });

    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return fail("Không đọc được hoá đơn");
    }
    const result = normalizeExtraction(response.parsed_output, urls.length);
    const kinds = [
      ...new Set(
        result.receipts
          .map((receipt) => receipt.kind)
          .filter((kind): kind is CategorizedKind => kind !== "receipt"),
      ),
    ];
    if (kinds.length > 0) {
      // The read already succeeded: without the category the form keeps its hint.
      const ids = await Promise.all(
        kinds.map((kind) =>
          ensureExpenseCategory(userId, KIND_CATEGORY[kind]).catch(
            (categoryError: unknown) => {
              console.error("Transfer category lookup failed", categoryError);
              return null;
            },
          ),
        ),
      );
      result.categoryIds = Object.fromEntries(
        kinds.map((kind, index) => [kind, ids[index]]),
      );
    }
    return ok(result);
  } catch (error) {
    console.error(error);
    await ReceiptOcrUsage.updateOne(usageKey, { $inc: { count: -1 } }).catch(
      (refundError: unknown) => console.error("OCR quota refund failed", refundError),
    );
    if (error instanceof Anthropic.AuthenticationError) {
      return fail("Chưa cấu hình đọc hoá đơn");
    }
    return fail("Không đọc được hoá đơn, thử lại");
  }
}
