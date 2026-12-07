import { Effect, Fiber } from "effect";

export const runImport = (
  program: Effect.Effect<void, Error>,
  onCancel: Effect.Effect<void>,
) =>
  Effect.gen(function* () {
    const importFiber = yield* Effect.forkChild(program);
    yield* onCancel.pipe(
      Effect.andThen(Fiber.interrupt(importFiber)),
      Effect.forkChild,
    );
    return yield* Fiber.join(importFiber);
  });
