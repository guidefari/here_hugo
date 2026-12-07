import { Effect } from "effect";
import type { ImportProduct } from "./contracts.ts";

export const importProducts = (
  ids: ReadonlyArray<number>,
  importOne: ImportProduct,
  options: { readonly concurrency: number },
) =>
  Effect.gen(function* () {
    if (!Number.isInteger(options.concurrency) || options.concurrency < 1) {
      return yield* Effect.fail(new RangeError("Concurrency must be a positive integer"));
    }
    yield* Effect.forEach(
      ids,
      (id) =>
        Effect.tryPromise({
          try: (signal) => importOne(id, { signal }),
          catch: (cause) => new Error("Product import failed", { cause }),
        }),
      { concurrency: options.concurrency, discard: true },
    );
  });
