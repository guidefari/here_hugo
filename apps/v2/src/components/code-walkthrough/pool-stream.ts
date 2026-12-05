import { Effect, Queue, Stream } from "effect";
import { runPool } from "../concurrency-demo/run";
import type { PoolEvent, PoolRun } from "./pool-state";

export const POOL_CANCEL = "walkthrough-pool-cancel";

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
        document.addEventListener(POOL_CANCEL, listener);
        const completion = runPool(run, (event) => Queue.offerUnsafe(queue, event), {
          lifetime: lifetime.signal,
          cancel: cancel.signal,
        }).finally(() => Queue.endUnsafe(queue));
        return { lifetime, completion, listener };
      }),
      (resource) =>
        Effect.promise(async () => {
          resource.lifetime.abort();
          document.removeEventListener(POOL_CANCEL, resource.listener);
          await resource.completion;
        }),
    ),
  );
