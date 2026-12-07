import { Effect } from "effect";
import type { ImportProduct } from "./product.ts";
import { importProducts } from "./import-products.ts";

export const importUntilCancelled = (
  ids: ReadonlyArray<number>,
  importOne: ImportProduct,
  options: { readonly concurrency: number },
  onCancel: Effect.Effect<void>,
) =>
  Effect.raceFirst(
    importProducts(ids, importOne, options),
    onCancel.pipe(Effect.andThen(Effect.interrupt)),
  );
