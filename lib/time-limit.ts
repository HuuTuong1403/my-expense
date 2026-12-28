/**
 * Waits at most `ms`, then rejects with an error carrying `code`. The work
 * itself is not cancelled; race() also handles a rejection that arrives later.
 */
export async function withTimeLimit<T>(work: Promise<T>, ms: number, code = "TIMEOUT"): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error("Timed out"), { code })), ms);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}
