import { expect, it } from "@effect/vitest";
import { Deferred, Effect, Fiber, Stream } from "effect";
import { afterEach, vi } from "vitest";
import { livePool, POOL_PAUSE } from "./pool-stream";
import type { PoolEvent } from "./pool-state";

afterEach(() => vi.useRealTimers());

for (const implementation of ["typescript", "effect"] as const) {
  it.effect.each(["interrupt", "finish-current"] as const)(
    `${implementation}: closing a paused %s stream releases its running work and timers`,
    (cancelPolicy) =>
      Effect.gen(function* () {
        vi.useFakeTimers({
          toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"],
        });
        const target = new EventTarget();
        const events: Array<PoolEvent> = [];
        const started = yield* Deferred.make<void>();
        const paused = yield* Deferred.make<void>();
        const fiber = yield* livePool(
          "owned",
          { implementation, concurrency: 3, focus: {}, cancelPolicy },
          target,
        ).pipe(
          Stream.runForEach((event) =>
            Effect.gen(function* () {
              events.push(event);
              if (event.type === "begin") {
                yield* Deferred.succeed(started, undefined);
              }
              if (event.type === "pause" && event.paused) {
                yield* Deferred.succeed(paused, undefined);
              }
            }),
          ),
          Effect.forkChild,
        );
        yield* Effect.yieldNow;
        yield* Effect.promise(() => vi.advanceTimersByTimeAsync(400));
        yield* Deferred.await(started);
        target.dispatchEvent(new CustomEvent(POOL_PAUSE, { detail: "owned" }));
        yield* Deferred.await(paused);
        expect(events.some((event) => event.type === "pause" && event.paused)).toBe(true);
        const closing = yield* Fiber.interrupt(fiber).pipe(Effect.forkChild);
        yield* Effect.promise(() => vi.runAllTimersAsync());
        yield* Fiber.join(closing);
        const count = events.length;
        yield* Effect.promise(() => vi.runAllTimersAsync());
        expect(events).toHaveLength(count);
        expect(vi.getTimerCount()).toBe(0);
      }),
  );
}
