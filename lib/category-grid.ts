interface GridCategory {
  id: string;
  parentId: string | null;
  sortOrder: number;
}

/** The categories offered as tiles; the chosen one is always among them. */
export function gridCategories<T extends GridCategory>(
  categories: T[],
  selectedId: string,
  size: number,
): T[] {
  const tiles = categories
    .filter((item) => !item.parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .slice(0, size);
  const selected = categories.find((item) => item.id === selectedId);
  if (!selected || tiles.includes(selected)) {
    return tiles;
  }
  return [...tiles.slice(0, size - 1), selected];
}
