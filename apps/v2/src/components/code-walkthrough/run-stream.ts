import { Effect, Queue, Stream } from "effect";
import { runTrace } from "../cancellation-demo/composition";
import type { TraceScenarioId } from "../cancellation-demo/composition";
import { runScenario } from "../cancellation-demo/scenario";
import { toRunEvent } from "./run-state";
import type { RunEvent } from "./run-state";
import type { LiveRun } from "./schema";
import type { TraceEvent } from "./trace-state";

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

export const liveTrace = (scenario: TraceScenarioId) =>
  Stream.callback<TraceEvent>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const lifetime = new AbortController();
        runTrace(
          scenario,
          (event) => {
            Queue.offerUnsafe(queue, event);
          },
          lifetime.signal,
        ).catch(() => Queue.endUnsafe(queue));
        return lifetime;
      }),
      (lifetime) => Effect.sync(() => lifetime.abort()),
    ),
  );
