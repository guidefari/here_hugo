import { Effect, Fiber } from "effect";

export const runImport = Effect.fnUntraced(function* (
  program: Effect.Effect<void, Error>,
  onCancel: Effect.Effect<void>,
) {
  const importFiber = yield* Effect.forkChild(program);
  yield* onCancel.pipe(
    Effect.andThen(Fiber.interrupt(importFiber)),
    Effect.forkChild,
  );
  return yield* Fiber.join(importFiber);
});
