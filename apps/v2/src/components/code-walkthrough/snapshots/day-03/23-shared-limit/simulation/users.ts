import { Effect, Fiber } from "effect";
import { alice, bob, RequestProgress } from "./api.ts";

export const runImports = (
  importProducts: (ids: ReadonlyArray<number>) => Effect.Effect<void>,
) =>
  Effect.gen(function* () {
    const report = yield* RequestProgress;
    const start = (ids: ReadonlyArray<number>) => {
      for (const id of ids) report(id, "queued");
      return Effect.forkChild(importProducts(ids));
    };
    const aliceImport = yield* start(alice);
    yield* Effect.sleep(750);
    const bobImport = yield* start(bob);
    yield* Effect.sleep(1500);
    yield* Fiber.interrupt(aliceImport);
    yield* Fiber.join(bobImport);
  });
