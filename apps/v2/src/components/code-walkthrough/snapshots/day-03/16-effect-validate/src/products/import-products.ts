import { Effect } from "effect";
import { importProduct, productIds } from "../runtime.ts";

export const importProducts = Effect.validate(productIds, importProduct, {
  concurrency: 3,
  discard: true,
});
