import { Effect } from "effect";
import { get } from "./products.ts";

const productIds = ["1", "2", "3"];
const program = Effect.forEach(productIds, (id) => get(`/api/products/${id}`), {
  concurrency: 2,
});

export const run = (signal: AbortSignal) =>
  Effect.runPromise(program, { signal });
