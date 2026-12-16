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

const traceEvents = (scenario: TraceScenarioId) =>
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

export const liveTrace = (scenario: TraceScenarioId) => {
  const events = traceEvents(scenario);
  if (
    !scenario.startsWith("cleanup") &&
    !scenario.startsWith("page-") &&
    !scenario.startsWith("imports-")
  ) {
    return events;
  }
  const slowdown = scenario.startsWith("cleanup") ? 4 : 2;
  return Stream.suspend(() => {
    let previous = 0;
    return events.pipe(
      Stream.mapEffect((event) => {
        const at = event.type === "started" ? 0 : event.at;
        const delay = (at - previous) * slowdown;
        previous = at;
        return delay > 0 ? Effect.as(Effect.sleep(delay), event) : Effect.succeed(event);
      }),
    );
  });
};
