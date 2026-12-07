import { Effect, Semaphore } from "effect";
import { importProduct } from "./simulate.ts";
import type { Product } from "./simulate.ts";

const cost = (product: Product) => (product.gallery ? 2 : 1);

export const importAll = (products: ReadonlyArray<Product>) =>
  Effect.gen(function* () {
    const capacity = yield* Semaphore.make(4);
    yield* Effect.forEach(
      products,
      (product) =>
        importProduct(product).pipe(
          Semaphore.withPermits(capacity, cost(product)),
        ),
      { concurrency: "unbounded", discard: true },
    );
  });
