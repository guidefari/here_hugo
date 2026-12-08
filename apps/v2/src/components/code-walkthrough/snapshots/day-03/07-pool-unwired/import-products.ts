import type { ImportOptions } from "./contracts.ts";

export async function importProducts(
  ids: ReadonlyArray<number>,
  importOne: (id: number) => Promise<void>,
  options: ImportOptions,
): Promise<void> {
  if (!Number.isInteger(options.concurrency) || options.concurrency < 1) {
    throw new RangeError("Concurrency must be a positive integer");
  }
  const remaining = ids.values();

  async function worker() {
    while (true) {
      options.signal.throwIfAborted();
      const next = remaining.next();
      if (next.done) {
        return;
      }
      await importOne(next.value);
    }
  }

  const workers = Array.from(
    { length: Math.min(options.concurrency, ids.length) },
    () => worker(),
  );
  const results = await Promise.allSettled(workers);
  const rejected = results.find((result) => result.status === "rejected");
  if (rejected) {
    throw rejected.reason;
  }
}
