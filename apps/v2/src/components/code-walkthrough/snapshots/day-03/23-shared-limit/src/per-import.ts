import { Effect } from "effect";
import { fetchProduct } from "../simulation/api.ts";

export const importProducts = (ids: ReadonlyArray<number>) =>
  Effect.forEach(ids, fetchProduct, {
    concurrency: 3,
    discard: true,
  });
