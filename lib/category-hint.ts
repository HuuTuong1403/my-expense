export type HintKind = "income" | "expense";

export type CategoryHints = Record<HintKind, Record<string, string>>;

export type CategorySource = "user" | "auto" | null;

export interface HintRow {
  type: HintKind;
  amount: number;
  categoryId: string;
  count: number;
  lastAt: Date;
}

export const HINT_MIN_COUNT = 2;
export const HINT_WINDOW_DAYS = 90;

/** Most used category per (type, amount); ties go to the most recent use. */
export function pickHints(rows: HintRow[]): CategoryHints {
  const best = new Map<string, HintRow>();
  for (const row of rows) {
    if (row.count < HINT_MIN_COUNT) {
      continue;
    }
    const key = `${row.type}:${row.amount}`;
    const current = best.get(key);
    if (
      !current ||
      row.count > current.count ||
      (row.count === current.count && row.lastAt > current.lastAt)
    ) {
      best.set(key, row);
    }
  }
  const hints: CategoryHints = { expense: {}, income: {} };
  for (const row of best.values()) {
    hints[row.type][String(row.amount)] = row.categoryId;
  }
  return hints;
}

/** Decides the category after amount/type changes without overriding the user. */
export function nextCategoryState(input: {
  hint: string | undefined;
  categoryId: string;
  source: CategorySource;
  categoryKindMatches: boolean;
}): { categoryId: string; source: CategorySource } {
  const { hint, categoryId, source, categoryKindMatches } = input;
  if (!categoryKindMatches) {
    return hint ? { categoryId: hint, source: "auto" } : { categoryId: "", source: null };
  }
  if (source === "user") {
    return { categoryId, source };
  }
  if (hint) {
    return { categoryId: hint, source: "auto" };
  }
  if (source === "auto") {
    return { categoryId: "", source: null };
  }
  return { categoryId, source };
}

export function hintFor(
  hints: CategoryHints | undefined,
  type: HintKind | "transfer",
  amount: number | "",
): string | undefined {
  if (!hints || type === "transfer" || amount === "") {
    return undefined;
  }
  return hints[type][String(amount)];
}

/** True when no category is set, or it is unknown, or it matches the type. */
export function categoryKindMatches(
  categories: { id: string; kind: HintKind }[],
  categoryId: string,
  type: HintKind | "transfer",
): boolean {
  if (!categoryId) {
    return true;
  }
  const category = categories.find((item) => item.id === categoryId);
  return !category || category.kind === type;
}
