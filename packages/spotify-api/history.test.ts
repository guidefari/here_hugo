import { expect, it } from "@effect/vitest";
import { Deferred, Effect, Exit, Fiber, Layer, Option, Ref } from "effect";
import { TestClock } from "effect/testing";
import { HistorySource, HistoryStore, collectHistory } from "./history";

it.effect("interrupts stalled Spotify work and records a timeout without committing progress", () =>
  Effect.gen(function* () {
    const started = yield* Deferred.make<void>();
    const stopped = yield* Ref.make(false);
    const failure = yield* Ref.make<string | null>(null);
    const source = Layer.succeed(
      HistorySource,
      HistorySource.of({
        read: () =>
          Deferred.succeed(started, undefined).pipe(
            Effect.andThen(Effect.never),
            Effect.onInterrupt(() => Ref.set(stopped, true)),
          ),
      }),
    );
    const store = Layer.succeed(
      HistoryStore,
      HistoryStore.of({
        acquire: (id) =>
          Effect.succeed(
            Option.some({
              id,
              accountId: null,
              checkpointAt: null,
              lastSuccessAt: null,
            }),
          ),
        commit: () => Effect.die("A timed-out source must not commit"),
        failed: (_lease, error) => Ref.set(failure, error.kind),
      }),
    );
    const fiber = yield* collectHistory({ id: "stalled", now: () => 1000 }).pipe(
      Effect.provide(Layer.merge(source, store)),
      Effect.exit,
      Effect.forkChild,
    );
    yield* Deferred.await(started);
    yield* TestClock.adjust("46 seconds");
    expect(Exit.isFailure(yield* Fiber.join(fiber))).toBe(true);
    expect(yield* Ref.get(failure)).toBe("timeout");
    expect(yield* Ref.get(stopped)).toBe(true);
  }),
);
