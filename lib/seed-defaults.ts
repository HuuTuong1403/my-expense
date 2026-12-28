import mongoose from "mongoose";
import { Wallet } from "@/models/wallet";
import { Category } from "@/models/category";
import { INSTALLMENT_CATEGORY } from "@/lib/installment";
import {
  BANK_CATEGORY,
  TRANSFER_CATEGORY,
  findCategoryByName,
  type CategoryDefinition,
} from "@/lib/receipt-ocr";

interface SeedCategory {
  name: string;
  kind: "income" | "expense";
  icon: string;
  color: string;
  children?: { name: string; icon: string; color: string }[];
}

const DEFAULT_CATEGORIES: SeedCategory[] = [
  { name: "Lương", kind: "income", icon: "MdWork", color: "#16a34a" },
  { name: "Thưởng", kind: "income", icon: "MdEmojiEvents", color: "#22c55e" },
  { name: "Đầu tư", kind: "income", icon: "MdTrendingUp", color: "#0d9488" },
  { name: "Quà tặng", kind: "income", icon: "FaGift", color: "#059669" },
  {
    name: BANK_CATEGORY.name,
    kind: "income",
    icon: BANK_CATEGORY.icon,
    color: BANK_CATEGORY.color,
  },
  { name: "Khác", kind: "income", icon: "MdMoreHoriz", color: "#64748b" },
  {
    name: "Ăn uống",
    kind: "expense",
    icon: "MdRestaurant",
    color: "#f97316",
    children: [
      { name: "Nhà hàng", icon: "MdDinnerDining", color: "#fb923c" },
      { name: "Cafe", icon: "MdLocalCafe", color: "#fdba74" },
    ],
  },
  {
    name: "Di chuyển",
    kind: "expense",
    icon: "MdDirectionsCar",
    color: "#3b82f6",
    children: [{ name: "Du lịch", icon: "MdFlight", color: "#60a5fa" }],
  },
  { name: "Nhà cửa", kind: "expense", icon: "MdHome", color: "#8b5cf6" },
  {
    name: "Mua sắm",
    kind: "expense",
    icon: "FaShoppingBag",
    color: "#ec4899",
    children: [
      { name: "Quần áo", icon: "MdCheckroom", color: "#f472b6" },
      { name: "Giày dép", icon: "FaShoePrints", color: "#db2777" },
    ],
  },
  {
    name: "Sức khỏe",
    kind: "expense",
    icon: "MdLocalHospital",
    color: "#ef4444",
  },
  { name: "Giáo dục", kind: "expense", icon: "MdSchool", color: "#6366f1" },
  {
    name: "Giải trí",
    kind: "expense",
    icon: "MdSportsEsports",
    color: "#14b8a6",
  },
  { name: "Hóa đơn", kind: "expense", icon: "MdReceipt", color: "#a855f7" },
  {
    name: INSTALLMENT_CATEGORY.name,
    kind: "expense",
    icon: INSTALLMENT_CATEGORY.icon,
    color: INSTALLMENT_CATEGORY.color,
  },
  {
    name: TRANSFER_CATEGORY.name,
    kind: "expense",
    icon: TRANSFER_CATEGORY.icon,
    color: TRANSFER_CATEGORY.color,
  },
  {
    name: "Gia đình",
    kind: "expense",
    icon: "MdFamilyRestroom",
    color: "#f43f5e",
  },
  {
    name: "Khác",
    kind: "expense",
    icon: "MdMoreHoriz",
    color: "#64748b",
    children: [{ name: "Làm bánh", icon: "MdCake", color: "#94a3b8" }],
  },
];

/**
 * A category some feature relies on, found by name or created. Called on demand:
 * by actions/receipt-ocr.ts for transfers read from screenshots ("Chuyển tiền",
 * "Hóa đơn", income "Ngân hàng"), and when the installments page opens
 * ("Trả góp"). A deleted one comes back the next time either happens.
 */
export async function ensureCategory(
  userId: string,
  definition: CategoryDefinition,
): Promise<string> {
  const uid = new mongoose.Types.ObjectId(userId);
  const sameKind = await Category.find({ userId: uid, kind: definition.kind })
    .select({ name: 1, kind: 1 })
    .lean();
  const existing = findCategoryByName(sameKind, definition.name, definition.kind);
  if (existing) {
    return String(existing._id);
  }
  const topLevel = await Category.countDocuments({ userId: uid, parentId: null });
  const created = await Category.findOneAndUpdate(
    { userId: uid, kind: definition.kind, name: definition.name },
    {
      $setOnInsert: {
        icon: definition.icon,
        color: definition.color,
        parentId: null,
        sortOrder: topLevel,
        isSystem: true,
      },
    },
    { upsert: true, new: true },
  ).lean();
  return String(created._id);
}

export async function seedUserDefaults(userId: string): Promise<void> {
  const uid = new mongoose.Types.ObjectId(userId);

  await Wallet.create({
    userId: uid,
    name: "Tiền mặt",
    type: "cash",
    icon: "MdPayments",
    color: "#16a34a",
    initialBalance: 0,
    currentBalance: 0,
    includeInTotal: true,
    sortOrder: 0,
    isArchived: false,
  });

  let order = 0;
  for (const item of DEFAULT_CATEGORIES) {
    const parent = await Category.create({
      userId: uid,
      name: item.name,
      kind: item.kind,
      icon: item.icon,
      color: item.color,
      parentId: null,
      sortOrder: order++,
      isSystem: true,
    });

    if (item.children) {
      let childOrder = 0;
      for (const child of item.children) {
        await Category.create({
          userId: uid,
          name: child.name,
          kind: item.kind,
          icon: child.icon,
          color: child.color,
          parentId: parent._id,
          sortOrder: childOrder++,
          isSystem: true,
        });
      }
    }
  }
}

export async function ensureUserDefaults(userId: string): Promise<void> {
  const uid = new mongoose.Types.ObjectId(userId);
  const parents = await Category.find({ userId: uid, parentId: null }).lean();
  const parentByKey = new Map(parents.map((item) => [`${item.kind}:${item.name}`, item]));

  for (const item of DEFAULT_CATEGORIES) {
    if (!item.children) {
      continue;
    }
    const parent = parentByKey.get(`${item.kind}:${item.name}`);
    if (!parent) {
      continue;
    }
    const existing = await Category.find({ userId: uid, parentId: parent._id }).lean();
    const names = new Set(existing.map((child) => child.name));
    let childOrder = existing.length;
    for (const child of item.children) {
      if (names.has(child.name)) {
        continue;
      }
      await Category.create({
        userId: uid,
        name: child.name,
        kind: item.kind,
        icon: child.icon,
        color: child.color,
        parentId: parent._id,
        sortOrder: childOrder++,
        isSystem: true,
      });
    }
  }
}
