import { Effect } from "effect";
import type { ImportProduct } from "./effect-product";

export const importProducts = (
  ids: ReadonlyArray<number>,
  importOne: ImportProduct,
  options: { readonly concurrency: number },
) =>
  Effect.gen(function* () {
    if (!Number.isInteger(options.concurrency) || options.concurrency < 1) {
      return yield* Effect.fail(
        new RangeError("Concurrency must be a positive integer"),
      );
    }
    yield* Effect.forEach(ids, importOne, {
      concurrency: options.concurrency,
      discard: true,
    });
  });
