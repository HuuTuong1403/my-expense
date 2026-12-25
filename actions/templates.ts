"use server";

import { revalidatePath } from "next/cache";
import type mongoose from "mongoose";
import { applyBalanceDelta, withMongoTransaction } from "@/lib/balance";
import { checkReferences, findInvalidReference } from "@/lib/money-references";
import { serializeDoc } from "@/lib/serialize";
import { fail, ok, requireUserId } from "@/lib/session";
import {
  TEMPLATE_HOME_MAX,
  TEMPLATE_MAX,
  templateIdSchema,
  templateSchema,
  templateUpdateSchema,
} from "@/lib/validations/template";
import { Category } from "@/models/category";
import { QuickTemplate, type IQuickTemplate } from "@/models/quick-template";
import { Transaction } from "@/models/transaction";
import { Wallet } from "@/models/wallet";
import type { QuickTemplateClient } from "@/types";

const INVALID = "Dữ liệu không hợp lệ";
const NOT_FOUND = "Không tìm thấy mẫu";
const BROKEN = "Mẫu cần sửa: ví hoặc danh mục không còn dùng được";
const HOME_FULL = `Tổng quan chỉ hiện tối đa ${TEMPLATE_HOME_MAX} mẫu`;

function revalidateTemplates() {
  revalidatePath("/");
  revalidatePath("/templates");
}

/** True when another template can still be shown on the overview. */
async function homeHasRoom(userId: string, exceptId?: string): Promise<boolean> {
  const others = await QuickTemplate.countDocuments({
    userId,
    onHome: true,
    ...(exceptId ? { _id: { $ne: exceptId } } : {}),
  });
  return others < TEMPLATE_HOME_MAX;
}

export async function listTemplatesAction() {
  const userId = await requireUserId();
  const [templates, wallets, categories] = await Promise.all([
    QuickTemplate.find({ userId }).sort({ onHome: -1, createdAt: 1, _id: 1 }).lean(),
    Wallet.find({ userId }).select("name isArchived type").lean(),
    Category.find({ userId }).select("name icon color kind").lean(),
  ]);
  const walletMap = new Map(wallets.map((item) => [String(item._id), item]));
  const categoryMap = new Map(categories.map((item) => [String(item._id), item]));

  return ok(
    templates.map((doc): QuickTemplateClient => {
      const template = serializeDoc<QuickTemplateClient>(doc);
      const wallet = walletMap.get(template.walletId);
      const category = categoryMap.get(template.categoryId);
      return {
        ...template,
        walletName: wallet?.name ?? "",
        categoryName: category?.name ?? "",
        categoryIcon: category?.icon ?? "",
        categoryColor: category?.color ?? "",
        // The same rule as findInvalidReference.
        broken:
          !wallet ||
          wallet.isArchived ||
          wallet.type === "savings" ||
          category?.kind !== template.type,
      };
    }),
  );
}

export async function createTemplateAction(input: unknown) {
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const invalid = await checkReferences(userId, parsed.data);
  if (invalid) {
    return fail(invalid);
  }
  if ((await QuickTemplate.countDocuments({ userId })) >= TEMPLATE_MAX) {
    return fail(`Tối đa ${TEMPLATE_MAX} mẫu ghi nhanh`);
  }
  if (parsed.data.onHome && !(await homeHasRoom(userId))) {
    return fail(HOME_FULL);
  }
  const template = await QuickTemplate.create({ ...parsed.data, userId });
  revalidateTemplates();
  return ok({ id: String(template._id) });
}

export async function updateTemplateAction(input: unknown) {
  const parsed = templateUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const { id, ...fields } = parsed.data;
  if (!(await QuickTemplate.exists({ _id: id, userId }))) {
    return fail(NOT_FOUND);
  }
  const invalid = await checkReferences(userId, fields);
  if (invalid) {
    return fail(invalid);
  }
  if (fields.onHome && !(await homeHasRoom(userId, id))) {
    return fail(HOME_FULL);
  }
  const updated = await QuickTemplate.updateOne({ _id: id, userId }, { $set: fields });
  if (updated.matchedCount === 0) {
    return fail(NOT_FOUND);
  }
  revalidateTemplates();
  return ok();
}

export async function deleteTemplateAction(input: unknown) {
  const parsed = templateIdSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();
  const deleted = await QuickTemplate.deleteOne({ _id: parsed.data.id, userId });
  if (deleted.deletedCount === 0) {
    return fail(NOT_FOUND);
  }
  revalidateTemplates();
  return ok();
}

type RecordResult = { transactionId: string } | { error: string };

/** Records the template as a transaction happening now. */
export async function recordTemplateAction(input: unknown) {
  const parsed = templateIdSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID);
  }
  const userId = await requireUserId();

  const result = await withMongoTransaction<RecordResult>(async (session) => {
    const template = (await QuickTemplate.findOne({ _id: parsed.data.id, userId })
      .session(session)
      .lean()) as unknown as (IQuickTemplate & { _id: mongoose.Types.ObjectId }) | null;
    if (!template) {
      return { error: NOT_FOUND };
    }
    if (await findInvalidReference(userId, template, session)) {
      return { error: BROKEN };
    }
    const { type, amount, walletId, categoryId, name } = template;
    const [transaction] = await Transaction.create(
      [{ userId, type, amount, walletId, categoryId, occurredAt: new Date(), note: name }],
      { session },
    );
    await applyBalanceDelta(session, userId, { type, amount, walletId: String(walletId) }, 1);
    return { transactionId: String(transaction._id) };
  });
  if ("error" in result) {
    return fail(result.error);
  }

  for (const path of ["/", "/transactions", "/wallets", "/budgets", "/reports"]) {
    revalidatePath(path);
  }
  return ok(result);
}
