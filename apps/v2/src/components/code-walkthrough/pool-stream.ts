import { Effect, Queue, Stream } from "effect";
import { pausableClock } from "../concurrency-demo/clock";
import { runPool } from "../concurrency-demo/run";
import type { PoolEvent, PoolRun } from "./pool-state";

export const POOL_CANCEL = "walkthrough-pool-cancel";
export const POOL_PAUSE = "walkthrough-pool-pause";

export const livePool = (key: string, run: PoolRun) =>
  Stream.callback<PoolEvent>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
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
        document.addEventListener(POOL_CANCEL, listener);
        document.addEventListener(POOL_PAUSE, toggle);
        const completion = runPool(run, (event) => Queue.offerUnsafe(queue, event), {
          lifetime: lifetime.signal,
          cancel: cancel.signal,
          clock,
        }).finally(() => Queue.endUnsafe(queue));
        return { lifetime, completion, listener, toggle };
      }),
      (resource) =>
        Effect.promise(async () => {
          resource.lifetime.abort();
          document.removeEventListener(POOL_CANCEL, resource.listener);
          document.removeEventListener(POOL_PAUSE, resource.toggle);
          await resource.completion;
        }),
    ),
  );
