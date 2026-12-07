import type { ImportOptions, ImportProduct } from "./contracts.ts";

export async function importProducts(
  ids: ReadonlyArray<number>,
  importOne: ImportProduct,
  options: ImportOptions,
): Promise<void> {
  if (!Number.isInteger(options.concurrency) || options.concurrency < 1) {
    throw new RangeError("Concurrency must be a positive integer");
  }
  const failure = new AbortController();
  const signal = AbortSignal.any([options.signal, failure.signal]);
  const remaining = ids.values();

  async function worker() {
    try {
      while (true) {
        signal.throwIfAborted();
        const next = remaining.next();
        if (next.done) {
          return;
        }
        await importOne(next.value, { signal });
      }
    } catch (error) {
      failure.abort(error);
      throw error;
    }
  }

  const workers = Array.from(
    { length: Math.min(options.concurrency, ids.length) },
    () => worker(),
  );
  const results = await Promise.allSettled(workers);
  const rejected = results.find((result) => result.status === "rejected");
  if (rejected) {
    throw signal.reason;
  }
}
