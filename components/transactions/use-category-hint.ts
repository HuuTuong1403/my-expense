"use client";

import { useQuery } from "@tanstack/react-query";
import { getAmountCategoryHintsAction } from "@/actions/transactions";
import type { CategoryHints } from "@/lib/category-hint";

export const CATEGORY_HINTS_KEY = ["amount-category-hints"] as const;

export function useCategoryHints(): CategoryHints | undefined {
  const query = useQuery({
    queryKey: CATEGORY_HINTS_KEY,
    queryFn: async () => {
      const result = await getAmountCategoryHintsAction();
      return result.data;
    },
    staleTime: 5 * 60_000,
  });
  return query.data;
}
