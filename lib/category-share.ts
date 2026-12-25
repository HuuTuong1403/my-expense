export interface CategorySlice {
  name: string;
  value: number;
  color: string;
}

export interface CategoryShare extends CategorySlice {
  percent: number;
}

const OTHER_COLOR = "#64748b";

/** Largest first; with `limit`, the smallest ones are folded into the last row. */
export function categoryShares(slices: CategorySlice[], limit = Infinity): CategoryShare[] {
  const sorted = slices.filter((slice) => slice.value > 0).sort((a, b) => b.value - a.value);
  const total = sorted.reduce((sum, slice) => sum + slice.value, 0);
  let rows = sorted;
  if (sorted.length > limit) {
    const rest = sorted.slice(limit - 1);
    rows = [
      ...sorted.slice(0, limit - 1),
      {
        name: `${rest.length} danh mục khác`,
        value: rest.reduce((sum, slice) => sum + slice.value, 0),
        color: OTHER_COLOR,
      },
    ];
  }
  return rows.map((row) => ({ ...row, percent: Math.round((row.value / total) * 100) }));
}
