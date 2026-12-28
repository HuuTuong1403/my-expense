"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { fail, ok, requireUserId } from "@/lib/session";
import { serializeDoc, serializeMany } from "@/lib/serialize";
import { Category } from "@/models/category";
import { Installment } from "@/models/installment";
import { RecurringRule } from "@/models/recurring-rule";
import { Transaction } from "@/models/transaction";
import {
  categoryReorderSchema,
  categorySchema,
  categoryUpdateSchema,
} from "@/lib/validations/category";
import type { CategoryClient } from "@/types";

export async function listCategories() {
  const userId = await requireUserId();
  const categories = await Category.find({ userId })
    .sort({ kind: 1, sortOrder: 1 })
    .lean();
  return serializeMany<CategoryClient>(categories);
}

export async function createCategoryAction(input: unknown) {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }

  const userId = await requireUserId();
  if (parsed.data.parentId) {
    const parent = await Category.findOne({
      _id: parsed.data.parentId,
      userId,
    });
    if (!parent) {
      return fail("Không tìm thấy danh mục cha");
    }
    if (parent.parentId) {
      return fail("Chỉ hỗ trợ danh mục 2 cấp");
    }
    if (parent.kind !== parsed.data.kind) {
      return fail("Danh mục con phải cùng loại với danh mục cha");
    }
  }

  const count = await Category.countDocuments({
    userId,
    kind: parsed.data.kind,
    parentId: parsed.data.parentId ?? null,
  });

  const category = await Category.create({
    userId,
    name: parsed.data.name,
    kind: parsed.data.kind,
    icon: parsed.data.icon,
    color: parsed.data.color,
    parentId: parsed.data.parentId ?? null,
    sortOrder: count,
    isSystem: false,
  });

  revalidatePath("/categories");
  revalidatePath("/transactions");
  return ok(serializeDoc<CategoryClient>(category));
}

export async function updateCategoryAction(input: unknown) {
  const parsed = categoryUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
  }

  const userId = await requireUserId();
  const category = await Category.findOne({ _id: parsed.data.id, userId });
  if (!category) {
    return fail("Không tìm thấy danh mục");
  }

  if (parsed.data.parentId) {
    if (parsed.data.parentId === parsed.data.id) {
      return fail("Không thể chọn chính nó làm danh mục cha");
    }
    const parent = await Category.findOne({
      _id: parsed.data.parentId,
      userId,
    });
    if (!parent || parent.parentId) {
      return fail("Danh mục cha không hợp lệ");
    }
  }

  const childCount = await Category.countDocuments({
    parentId: category._id,
    userId,
  });
  if (childCount > 0 && parsed.data.parentId) {
    return fail(
      "Danh mục đang có danh mục con, không thể chuyển thành danh mục con",
    );
  }

  category.name = parsed.data.name;
  category.kind = parsed.data.kind;
  category.icon = parsed.data.icon;
  category.color = parsed.data.color;
  category.parentId = parsed.data.parentId
    ? new mongoose.Types.ObjectId(parsed.data.parentId)
    : null;
  await category.save();

  revalidatePath("/categories");
  revalidatePath("/budgets");
  return ok(serializeDoc<CategoryClient>(category));
}

export async function deleteCategoryAction(id: string) {
  const userId = await requireUserId();
  const childIds = await Category.find({ userId, parentId: id }).distinct("_id");
  const rules = await RecurringRule.countDocuments({
    userId,
    categoryId: { $in: [id, ...childIds] },
  });
  if (rules > 0) {
    return fail(
      `Danh mục đang dùng cho ${rules} khoản định kỳ. Hãy đổi danh mục hoặc xóa các khoản đó trước.`,
    );
  }
  const plans = await Installment.countDocuments({
    userId,
    categoryId: { $in: [id, ...childIds] },
    status: "active",
  });
  if (plans > 0) {
    return fail(
      `Danh mục đang dùng cho ${plans} khoản trả góp. Hãy đổi danh mục hoặc xóa các khoản đó trước.`,
    );
  }
  const used = await Transaction.exists({ userId, categoryId: id });
  const childUsed = await Transaction.exists({
    userId,
    categoryId: { $in: childIds },
  });
  if (used || childUsed) {
    return fail("Không thể xóa danh mục đang được dùng trong giao dịch");
  }

  await Category.deleteMany({ userId, $or: [{ _id: id }, { parentId: id }] });
  revalidatePath("/categories");
  revalidatePath("/budgets");
  return ok();
}

export async function reorderCategoriesAction(input: unknown) {
  const parsed = categoryReorderSchema.safeParse(input);
  if (!parsed.success) {
    return fail("Dữ liệu sắp xếp không hợp lệ");
  }

  const userId = await requireUserId();
  await Promise.all(
    parsed.data.items.map((item) =>
      Category.updateOne(
        { _id: item.id, userId },
        { sortOrder: item.sortOrder, parentId: item.parentId },
      ),
    ),
  );
  revalidatePath("/categories");
  return ok();
}
