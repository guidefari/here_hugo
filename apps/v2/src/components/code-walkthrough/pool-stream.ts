import { Effect, Exit, Queue, Scope, Stream } from "effect";
import { pausableClock } from "../concurrency-demo/clock";
import { runPool } from "../concurrency-demo/run";
import type { PoolEvent, PoolRun } from "./pool-state";

export const POOL_CANCEL = "walkthrough-pool-cancel";
export const POOL_PAUSE = "walkthrough-pool-pause";

export const livePool = (key: string, run: PoolRun, events: EventTarget = document) =>
  Stream.callback<PoolEvent>((queue) =>
    Effect.acquireRelease(
      Effect.gen(function* () {
        const lifetime = new AbortController();
        const cancel = new AbortController();
        const listener = (event: Event) => {
          if ("detail" in event && event.detail === key) {
            cancel.abort();
          }
        };
        const clock = pausableClock();
        const toggle = (event: Event) => {
          if (!("detail" in event) || event.detail !== key || lifetime.signal.aborted) {
            return;
          }
          if (clock.paused()) {
            clock.resume();
          } else {
            clock.pause();
          }
          Queue.offerUnsafe(queue, { type: "pause", paused: clock.paused() });
        };
        events.addEventListener(POOL_CANCEL, listener);
        events.addEventListener(POOL_PAUSE, toggle);
        const scope = yield* Scope.make();
        yield* runPool(run, (event) => Queue.offerUnsafe(queue, event), {
          lifetime: lifetime.signal,
          cancel: cancel.signal,
          clock,
        }).pipe(
          Effect.ensuring(Effect.sync(() => Queue.endUnsafe(queue))),
          Effect.interruptible,
          Effect.forkIn(scope),
        );
        return { lifetime, scope, listener, toggle };
      }),
      (resource) =>
        Effect.gen(function* () {
          resource.lifetime.abort();
          events.removeEventListener(POOL_CANCEL, resource.listener);
          events.removeEventListener(POOL_PAUSE, resource.toggle);
          yield* Scope.close(resource.scope, Exit.void);
        }),
    ),
  );
