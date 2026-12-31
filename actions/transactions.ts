"use server";

import mongoose from "mongoose";
import type { z } from "zod";
import { revalidatePath } from "next/cache";
import { fail, ok, requireUserId } from "@/lib/session";
import { serializeDoc } from "@/lib/serialize";
import { applyBalanceDelta, withMongoTransaction } from "@/lib/balance";
import { deleteTransactions, restoreTransactions } from "@/lib/deleted-transactions";
import {
  buildListFilter,
  hydrateTransactions,
  parseCursor,
} from "@/lib/transaction-query";
import { Transaction } from "@/models/transaction";
import { Category } from "@/models/category";
import { Wallet } from "@/models/wallet";
import {
  HINT_MIN_COUNT,
  HINT_WINDOW_DAYS,
  pickHints,
  type CategoryHints,
  type HintKind,
} from "@/lib/category-hint";
import {
  bulkCreateSchema,
  bulkDeleteSchema,
  bulkUpdateSchema,
  calendarStatsSchema,
  restoreSchema,
  transactionIdsByDaySchema,
  transactionListSchema,
  transactionSchema,
  transactionUpdateSchema,
} from "@/lib/validations/transaction";
import type { CalendarDayStat, TransactionClient, TransactionPage, TransactionTotals } from "@/types";
import { getDayRange } from "@/lib/date-range";
import { planBulkEdit } from "@/lib/bulk-edit";
import {
  destroyReceipt,
  resolveReceipts,
  signReceiptUpload,
} from "@/lib/cloudinary";
import { removedReceiptIds, type ReceiptImage } from "@/lib/receipt-image";

function resolveReceiptsOrFail(
  userId: string,
  input: { receipts: { url: string; publicId: string }[] },
): { receipts: ReceiptImage[] } | { error: string } {
  try {
    const receipts = resolveReceipts(userId, input.receipts);
    return receipts ? { receipts } : { error: "Ảnh hoá đơn không hợp lệ" };
  } catch {
    return { error: "Chưa cấu hình Cloudinary" };
  }
}

const PAGE_SIZE = 30;

/** Debt transactions follow their debt: only the debts page changes them. */
const DEBT_LOCKED = "Hãy sửa hoặc xoá ở trang Ghi nợ";

function toObjectId(value?: string | null) {
  return value ? new mongoose.Types.ObjectId(value) : null;
}

export async function listTransactionsAction(input: unknown) {
  const parsed = transactionListSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Bộ lọc không hợp lệ");
  }

  const userId = await requireUserId();
  const limit = parsed.data.limit ?? PAGE_SIZE;
  const filter = await buildListFilter(userId, parsed.data);
  const cursor = parseCursor(parsed.data.cursor);

  if (cursor) {
    const and = (filter.$and as unknown[]) ?? [];
    and.push({
      $or: [
        { occurredAt: { $lt: cursor.occurredAt } },
        { occurredAt: cursor.occurredAt, _id: { $lt: cursor.id } },
      ],
    });
    filter.$and = and;
  }

  const rows = await Transaction.find(filter)
    .sort({ occurredAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const items = await hydrateTransactions(
    userId,
    page as Record<string, unknown>[],
  );
  const last = page[page.length - 1] as
    | { occurredAt: Date; _id: mongoose.Types.ObjectId }
    | undefined;
  const nextCursor =
    hasMore && last
      ? `${new Date(last.occurredAt).toISOString()}|${String(last._id)}`
      : null;

  return ok<TransactionPage>({ items, nextCursor });
}

function intersectOccurredAt(
  filter: Record<string, unknown>,
  from: Date,
  to: Date,
) {
  const current = (filter.occurredAt as { $gte?: Date; $lte?: Date } | undefined) ?? {};
  filter.occurredAt = {
    $gte: current.$gte && current.$gte > from ? current.$gte : from,
    $lte: current.$lte && current.$lte < to ? current.$lte : to,
  };
}

function toAggregateMatch(userId: string, filter: Record<string, unknown>) {
  const match: Record<string, unknown> = {
    ...filter,
    userId: new mongoose.Types.ObjectId(userId),
  };
  if (Array.isArray(filter.$or)) {
    match.$or = filter.$or.map((clause) => {
      const entries = Object.entries(clause as Record<string, string>);
      const [key, value] = entries[0] ?? [];
      return key ? { [key]: new mongoose.Types.ObjectId(value) } : clause;
    });
  }
  const category = filter.categoryId as { $in?: unknown[] } | undefined;
  if (category?.$in) {
    match.categoryId = {
      $in: category.$in.map((id) =>
        typeof id === "string" ? new mongoose.Types.ObjectId(id) : id,
      ),
    };
  }
  return match;
}

export async function listTransactionIdsByDayAction(input: unknown) {
  const parsed = transactionIdsByDaySchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Bộ lọc không hợp lệ");
  }

  const userId = await requireUserId();
  const filter = await buildListFilter(userId, parsed.data);
  const day = getDayRange(parsed.data.date);
  intersectOccurredAt(filter, day.from, day.to);
  // Debt rows cannot be ticked.
  filter.type = { $ne: "debt" };

  const rows = await Transaction.find(filter).select("_id").lean();
  return ok(rows.map((row) => String(row._id)));
}

export async function getCalendarStatsAction(input: unknown) {
  const parsed = calendarStatsSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Khoảng ngày không hợp lệ");
  }

  const userId = await requireUserId();
  const filter = await buildListFilter(userId, {
    period: "custom",
    from: parsed.data.from,
    to: parsed.data.to,
    keyword: parsed.data.keyword,
    walletId: parsed.data.walletId,
    categoryIds: parsed.data.categoryIds,
    minAmount: parsed.data.minAmount,
    maxAmount: parsed.data.maxAmount,
  });
  const match = toAggregateMatch(userId, filter);

  const rows = await Transaction.aggregate<{
    _id: string;
    income: number;
    expense: number;
  }>([
    { $match: match },
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: "$occurredAt",
            timezone: "Asia/Ho_Chi_Minh",
          },
        },
        income: {
          $sum: { $cond: [{ $eq: ["$type", "income"] }, "$amount", 0] },
        },
        expense: {
          $sum: { $cond: [{ $eq: ["$type", "expense"] }, "$amount", 0] },
        },
      },
    },
  ]);

  return ok<CalendarDayStat[]>(
    rows.map((row) => ({
      date: row._id,
      income: row.income,
      expense: row.expense,
      remaining: row.income - row.expense,
    })),
  );
}

export async function getTransactionTotalsAction(input: unknown) {
  const parsed = transactionListSchema
    .omit({ cursor: true, limit: true })
    .safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Bộ lọc không hợp lệ");
  }

  const userId = await requireUserId();
  const filter = await buildListFilter(userId, parsed.data);
  const match = toAggregateMatch(userId, filter);
  const [row] = await Transaction.aggregate<{ income: number; expense: number }>([
    { $match: match },
    {
      $group: {
        _id: null,
        income: {
          $sum: { $cond: [{ $eq: ["$type", "income"] }, "$amount", 0] },
        },
        expense: {
          $sum: { $cond: [{ $eq: ["$type", "expense"] }, "$amount", 0] },
        },
      },
    },
  ]);

  return ok<TransactionTotals>({
    income: row?.income ?? 0,
    expense: row?.expense ?? 0,
  });
}

export async function createTransactionAction(input: unknown) {
  const parsed = transactionSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }

  const userId = await requireUserId();
  const payload = parsed.data;
  const resolved = resolveReceiptsOrFail(userId, payload);
  if ("error" in resolved) {
    return fail(resolved.error);
  }

  const created = await withMongoTransaction(async (session) => {
    const docs = await Transaction.create(
      [
        {
          userId: new mongoose.Types.ObjectId(userId),
          type: payload.type,
          amount: payload.amount,
          walletId: toObjectId(payload.walletId),
          fromWalletId: toObjectId(payload.fromWalletId),
          toWalletId: toObjectId(payload.toWalletId),
          categoryId: toObjectId(payload.categoryId),
          occurredAt: new Date(payload.occurredAt),
          note: payload.note ?? "",
          receipts: resolved.receipts,
        },
      ],
      { session },
    );
    await applyBalanceDelta(session, userId, payload, 1);
    return docs[0];
  });

  revalidatePath("/");
  revalidatePath("/transactions");
  revalidatePath("/wallets");
  revalidatePath("/budgets");
  revalidatePath("/reports");
  return ok(serializeDoc<TransactionClient>(created));
}

export async function updateTransactionAction(input: unknown) {
  const parsed = transactionUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }

  const userId = await requireUserId();
  const resolved = resolveReceiptsOrFail(userId, parsed.data);
  if ("error" in resolved) {
    return fail(resolved.error);
  }
  const existing = await Transaction.findOne({ _id: parsed.data.id, userId });
  if (!existing) {
    return fail("Không tìm thấy giao dịch");
  }
  if (existing.type === "debt") {
    return fail(DEBT_LOCKED);
  }
  const removedReceipts = removedReceiptIds(existing.receipts, resolved.receipts);

  await withMongoTransaction(async (session) => {
    await applyBalanceDelta(
      session,
      userId,
      {
        type: existing.type,
        amount: existing.amount,
        walletId: existing.walletId ? String(existing.walletId) : null,
        fromWalletId: existing.fromWalletId
          ? String(existing.fromWalletId)
          : null,
        toWalletId: existing.toWalletId ? String(existing.toWalletId) : null,
      },
      -1,
    );

    existing.type = parsed.data.type;
    existing.amount = parsed.data.amount;
    existing.walletId = toObjectId(parsed.data.walletId);
    existing.fromWalletId = toObjectId(parsed.data.fromWalletId);
    existing.toWalletId = toObjectId(parsed.data.toWalletId);
    existing.categoryId = toObjectId(parsed.data.categoryId);
    existing.occurredAt = new Date(parsed.data.occurredAt);
    existing.note = parsed.data.note ?? "";
    existing.receipts = resolved.receipts;
    await existing.save({ session });
    await applyBalanceDelta(session, userId, parsed.data, 1);
  });

  await Promise.all(removedReceipts.map((id) => destroyReceipt(id)));

  revalidatePath("/");
  revalidatePath("/transactions");
  revalidatePath("/wallets");
  revalidatePath("/budgets");
  revalidatePath("/reports");
  return ok();
}

export async function deleteTransactionsAction(input: unknown) {
  const parsed = bulkDeleteSchema.safeParse(input);
  if (!parsed.success) {
    return fail("Danh sách xóa không hợp lệ");
  }

  const userId = await requireUserId();
  if (await Transaction.exists({ _id: { $in: parsed.data.ids }, userId, type: "debt" })) {
    return fail(DEBT_LOCKED);
  }
  const result = await deleteTransactions(userId, parsed.data.ids);

  revalidatePath("/");
  revalidatePath("/transactions");
  revalidatePath("/wallets");
  revalidatePath("/budgets");
  revalidatePath("/reports");
  return ok(result);
}

const RESTORE_ERROR = {
  gone: "Không còn hoàn tác được",
  reference: "Ví hoặc danh mục của giao dịch đã bị xóa",
  duplicate: "Kỳ này đã được ghi lại",
};

/** Undoes one delete, see `deleteTransactionsAction`. */
export async function restoreTransactionsAction(input: unknown) {
  const parsed = restoreSchema.safeParse(input);
  if (!parsed.success) {
    return fail(RESTORE_ERROR.gone);
  }

  const userId = await requireUserId();
  const result = await restoreTransactions(userId, parsed.data.batchId);
  if ("error" in result) {
    return fail(RESTORE_ERROR[result.error]);
  }

  revalidatePath("/");
  revalidatePath("/transactions");
  revalidatePath("/wallets");
  revalidatePath("/budgets");
  revalidatePath("/reports");
  return ok(result);
}

export async function getReceiptUploadSignatureAction() {
  const userId = await requireUserId();
  try {
    return ok(signReceiptUpload(userId));
  } catch (error) {
    console.error(error);
    return fail("Chưa cấu hình Cloudinary");
  }
}

export async function getAmountCategoryHintsAction() {
  const userId = await requireUserId();
  const uid = new mongoose.Types.ObjectId(userId);
  const since = new Date(Date.now() - HINT_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const [groups, categories] = await Promise.all([
    Transaction.aggregate<{
      _id: { type: HintKind; amount: number; categoryId: mongoose.Types.ObjectId };
      count: number;
      lastAt: Date;
    }>([
      {
        $match: {
          userId: uid,
          type: { $in: ["income", "expense"] },
          categoryId: { $ne: null },
          occurredAt: { $gte: since },
        },
      },
      {
        $group: {
          _id: { type: "$type", amount: "$amount", categoryId: "$categoryId" },
          count: { $sum: 1 },
          lastAt: { $max: "$occurredAt" },
        },
      },
      { $match: { count: { $gte: HINT_MIN_COUNT } } },
    ]),
    Category.find({ userId }).select("_id").lean(),
  ]);
  const existing = new Set(categories.map((item) => String(item._id)));
  const hints: CategoryHints = pickHints(
    groups
      .filter((group) => existing.has(String(group._id.categoryId)))
      .map((group) => ({
        type: group._id.type,
        amount: group._id.amount,
        categoryId: String(group._id.categoryId),
        count: group.count,
        lastAt: group.lastAt,
      })),
  );
  return ok(hints);
}

export async function createTransactionsBulkAction(input: unknown) {
  const parsed = bulkCreateSchema.safeParse(input);
  if (!parsed.success) {
    return fail("Danh sách giao dịch không hợp lệ (tối đa 50 dòng)");
  }

  const userId = await requireUserId();
  const rowErrors: Record<number, string> = {};
  const rows: {
    index: number;
    data: z.output<typeof transactionSchema>;
    receipts: ReceiptImage[];
  }[] = [];

  parsed.data.rows.forEach((raw, index) => {
    const result = transactionSchema.safeParse(raw);
    if (!result.success) {
      rowErrors[index] = result.error.issues[0]?.message ?? "Dữ liệu không hợp lệ";
      return;
    }
    if (result.data.type === "transfer") {
      rowErrors[index] = "Không hỗ trợ chuyển khoản trong bảng";
      return;
    }
    const resolved = resolveReceiptsOrFail(userId, result.data);
    if ("error" in resolved) {
      rowErrors[index] = resolved.error;
      return;
    }
    rows.push({ index, data: result.data, receipts: resolved.receipts });
  });

  const walletIds = [...new Set(rows.map((row) => row.data.walletId ?? ""))].filter(
    (id) => mongoose.isValidObjectId(id),
  );
  const categoryIds = [...new Set(rows.map((row) => row.data.categoryId ?? ""))].filter(
    (id) => mongoose.isValidObjectId(id),
  );
  const [wallets, categories] = await Promise.all([
    Wallet.find({ _id: { $in: walletIds }, userId, isArchived: false })
      .select("_id")
      .lean(),
    Category.find({ _id: { $in: categoryIds }, userId }).select("_id kind").lean(),
  ]);
  const walletSet = new Set(wallets.map((item) => String(item._id)));
  const categoryKind = new Map(
    categories.map((item) => [String(item._id), item.kind as string]),
  );

  for (const row of rows) {
    if (!walletSet.has(row.data.walletId ?? "")) {
      rowErrors[row.index] = "Ví không hợp lệ";
    } else if (categoryKind.get(row.data.categoryId ?? "") !== row.data.type) {
      rowErrors[row.index] = "Danh mục không hợp lệ";
    }
  }

  const errorCount = Object.keys(rowErrors).length;
  if (errorCount > 0) {
    return {
      success: false as const,
      error: `Có ${errorCount} dòng không hợp lệ`,
      rowErrors,
    };
  }

  try {
    await withMongoTransaction(async (session) => {
      for (const row of rows) {
        await Transaction.create(
          [
            {
              userId: new mongoose.Types.ObjectId(userId),
              type: row.data.type,
              amount: row.data.amount,
              walletId: toObjectId(row.data.walletId),
              fromWalletId: null,
              toWalletId: null,
              categoryId: toObjectId(row.data.categoryId),
              occurredAt: new Date(row.data.occurredAt),
              note: row.data.note ?? "",
              receipts: row.receipts,
            },
          ],
          { session },
        );
        await applyBalanceDelta(session, userId, row.data, 1);
      }
    });
  } catch (error) {
    console.error(error);
    return fail("Không lưu được giao dịch");
  }

  revalidatePath("/");
  revalidatePath("/transactions");
  revalidatePath("/wallets");
  revalidatePath("/budgets");
  revalidatePath("/reports");
  return ok({ created: rows.length });
}

export async function bulkUpdateTransactionsAction(input: unknown) {
  const parsed = bulkUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }
  const { ids, categoryId, date, note } = parsed.data;
  if (!ids.every((id) => mongoose.isValidObjectId(id))) {
    return fail("Có giao dịch không tồn tại");
  }

  const userId = await requireUserId();
  const uniqueIds = [...new Set(ids)];
  const txs = await Transaction.find({ _id: { $in: uniqueIds }, userId });
  if (txs.length !== uniqueIds.length) {
    return fail("Có giao dịch không tồn tại");
  }
  if (txs.some((tx) => tx.type === "debt")) {
    return fail(DEBT_LOCKED);
  }

  if (categoryId) {
    const kind = txs[0]?.type;
    if (
      (kind !== "expense" && kind !== "income") ||
      !txs.every((tx) => tx.type === kind)
    ) {
      return fail(
        "Chỉ đổi danh mục khi các giao dịch cùng là Chi hoặc cùng là Thu",
      );
    }
    const category = mongoose.isValidObjectId(categoryId)
      ? await Category.findOne({ _id: categoryId, userId }).lean()
      : null;
    if (!category || category.kind !== kind) {
      return fail("Danh mục không hợp lệ");
    }
  }

  // Computed once, outside the transaction: a retried transaction must
  // re-apply the same values, not append the note a second time.
  const plans = txs.map((tx) => ({
    id: tx._id,
    plan: planBulkEdit(tx, { categoryId, date, note }),
  }));

  try {
    await withMongoTransaction(async (session) => {
      for (const { id, plan } of plans) {
        const { categoryId: planCategoryId, ...rest } = plan;
        await Transaction.updateOne(
          { _id: id, userId },
          {
            $set: {
              ...rest,
              ...(planCategoryId
                ? { categoryId: new mongoose.Types.ObjectId(planCategoryId) }
                : {}),
            },
          },
          { session },
        );
      }
    });
  } catch (error) {
    console.error(error);
    return fail("Không cập nhật được giao dịch");
  }

  revalidatePath("/");
  revalidatePath("/transactions");
  revalidatePath("/budgets");
  revalidatePath("/reports");
  return ok({ updated: txs.length });
}
