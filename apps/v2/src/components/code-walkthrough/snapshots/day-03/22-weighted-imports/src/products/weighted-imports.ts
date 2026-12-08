import { Effect, Semaphore } from "effect";
import { importProduct } from "../../simulation/supplier-capacity.ts";
import type { Product } from "../../simulation/supplier-capacity.ts";

const cost = (product: Product) => (product.gallery ? 2 : 1);

export const importAll = Effect.fnUntraced(function* (
  products: ReadonlyArray<Product>,
) {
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
