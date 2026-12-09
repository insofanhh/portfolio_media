export async function concurrentMap<T, U>(items: readonly T[], concurrency: number, task: (item: T, index: number) => Promise<U>): Promise<U[]> {
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error("Invalid concurrency.");
  const results: U[] = new Array(items.length);
  let next = 0, failed = false, failure: unknown;
  async function run() {
    while (!failed) {
      const index = next++;
      if (index >= items.length) return;
      try { results[index] = await task(items[index], index); }
      catch (error) { if (!failed) { failed = true; failure = error; } }
    }
  }
  // Settle all started operations before the caller can clean up files or retry.
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run));
  if (failed) throw failure;
  return results;
}
