import { Effect } from "effect";
import type { ImportOptions, ImportProduct } from "./contracts";

export async function importProducts(
  ids: ReadonlyArray<number>,
  importOne: ImportProduct,
  options: ImportOptions,
): Promise<void> {
  if (!Number.isInteger(options.concurrency) || options.concurrency < 1) {
    throw new RangeError("Concurrency must be a positive integer");
  }
  options.signal.throwIfAborted();
  return Effect.runPromise(
    Effect.forEach(
      ids,
      (id) =>
        Effect.tryPromise({
          try: (signal) => importOne(id, { signal }),
          catch: (cause) => new Error("Product import failed", { cause }),
        }),
      { concurrency: options.concurrency, discard: true },
    ),
    { signal: options.signal },
  );
}
