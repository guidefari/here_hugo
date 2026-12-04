import { Effect, Queue, Stream } from "effect";
import { runScenario } from "../cancellation-demo/scenario";
import { toRunEvent } from "./run-state";
import type { RunEvent } from "./run-state";
import type { LiveRun } from "./schema";

export const liveRun = (run: LiveRun) =>
  Stream.callback<RunEvent>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const lifetime = new AbortController();
        runScenario(
          run,
          (event) => {
            Queue.offerUnsafe(queue, toRunEvent(event));
          },
          lifetime.signal,
        ).catch(() => Queue.endUnsafe(queue));
        return lifetime;
      }),
      (lifetime) => Effect.sync(() => lifetime.abort()),
    ),
  );
