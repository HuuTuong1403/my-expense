/** MongoDB duplicate key error (E11000), e.g. a conditional upsert hitting a unique index. */
export function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === 11000
  );
}

/**
 * Runs a conditional upsert, retrying once on E11000. A non-equality filter
 * (e.g. `count: { $lt: N }`) stops MongoDB from retrying for us, so two
 * concurrent first inserts would otherwise make the loser fail. A second
 * E11000 means the filter really no longer matches; it is rethrown.
 */
export async function upsertWithDuplicateRetry<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    return run();
  }
}
