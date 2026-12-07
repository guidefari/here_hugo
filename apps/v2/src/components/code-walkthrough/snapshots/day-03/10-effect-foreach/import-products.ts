import { Effect } from "effect";
import { importProduct, productIds } from "./products.ts";

export const importProducts = Effect.forEach(productIds, importProduct, {
  concurrency: 3,
  discard: true,
});
