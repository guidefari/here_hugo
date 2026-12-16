import { Effect } from "effect";
import { importProduct, productIds } from "../runtime.ts";

export const importProducts = Effect.forEach(
  productIds,
  (id) => Effect.uninterruptible(importProduct(id)),
  { concurrency: 3, discard: true },
);
