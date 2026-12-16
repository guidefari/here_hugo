import { Effect, Semaphore } from "effect";
import { fetchProduct } from "../simulation/api.ts";

export const makeImporter = Effect.gen(function* () {
  const limit = yield* Semaphore.make(3);

  return (ids: ReadonlyArray<number>) =>
    Effect.forEach(
      ids,
      (id) => fetchProduct(id).pipe(Semaphore.withPermit(limit)),
      { concurrency: 3, discard: true },
    );
});
