/**
 * Mongo condition for `amount` between two optional bounds (both inclusive).
 * Bounds typed the wrong way round are swapped; no bounds → null.
 */
export function amountRangeCondition(
  min: number | undefined,
  max: number | undefined,
): { $gte?: number; $lte?: number } | null {
  if (min === undefined && max === undefined) {
    return null;
  }
  const [low, high] =
    min !== undefined && max !== undefined && min > max ? [max, min] : [min, max];
  return {
    ...(low !== undefined ? { $gte: low } : {}),
    ...(high !== undefined ? { $lte: high } : {}),
  };
}
