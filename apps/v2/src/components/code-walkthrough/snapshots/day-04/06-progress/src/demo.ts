import { Effect, Fiber, PubSub, Stream } from "effect";
import { showProgress } from "./progress.ts";

export function demo(
  emit: (line: string) => void,
  signal: AbortSignal,
): Promise<void> {
  return Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const updates = yield* PubSub.unbounded<number>();
        const completed = Stream.fromPubSub(updates);
        const viewer = yield* showProgress(completed, emit).pipe(
          Effect.forkScoped,
        );
        const job = yield* Effect.forEach([1, 2, 3, 4, 5], (id) =>
          Effect.gen(function* () {
            yield* Effect.sleep("400 millis");
            emit(`job saved row ${id}`);
            yield* PubSub.publish(updates, 1);
          }),
        ).pipe(Effect.forkScoped);
        yield* Effect.sleep("1100 millis");
        yield* Fiber.interrupt(viewer);
        emit("viewer disconnected");
        yield* Fiber.join(job);
        emit("job finished: 5 rows saved");
      }),
    ),
    { signal },
  );
}
