import { afterEach, describe, expect, it, vi } from "vitest";
import { applyTraceEvent, idleTrace } from "../code-walkthrough/trace-state";
import { runTrace } from "./composition";
import type { TraceEvent, TraceScenarioId } from "./composition";

afterEach(() => vi.useRealTimers());

async function play(scenario: TraceScenarioId) {
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
      "performance",
    ],
  });
  const events: Array<TraceEvent> = [];
  const lifetime = new AbortController();
  const done = runTrace(
    scenario,
    (event) => events.push(event),
    lifetime.signal,
  );
  await vi.runAllTimersAsync();
  await done;
  const state = events.reduce(applyTraceEvent, idleTrace("test", scenario));
  return { state, timers: vi.getTimerCount() };
}

const summarise = (state: Awaited<ReturnType<typeof play>>["state"]) =>
  state.lanes.map((lane) =>
    state.segments
      .filter((segment) => segment.lane === lane)
      .map(
        (segment) =>
          `${segment.kind}:${segment.interrupted ? "interrupted" : "done"}`,
      ),
  );

describe("composition traces", () => {
  it("stops the import mid-validation so saving never starts", async () => {
    const { state, timers } = await play("import");
    expect(state.settled?.outcome).toBe("cancelled");
    expect(summarise(state)).toEqual([["work:done"], ["work:interrupted"], []]);
    expect(timers).toBe(0);
  });

  it("interrupts both in-flight requests and never sends the queued one", async () => {
    const { state, timers } = await play("batch");
    expect(state.settled?.outcome).toBe("cancelled");
    expect(summarise(state)).toEqual([
      ["work:interrupted"],
      ["work:interrupted"],
      [],
    ]);
    expect(timers).toBe(0);
  });

  it("cancels the wait before the next refresh", async () => {
    const { state, timers } = await play("refresh");
    expect(state.settled?.outcome).toBe("cancelled");
    expect(summarise(state)).toEqual([
      ["work:done", "wait:done", "work:done", "wait:interrupted"],
    ]);
    expect(timers).toBe(0);
  });

  it("stops each run within a tick of the user leaving", async () => {
    for (const scenario of ["import", "batch", "refresh"] as const) {
      const { state } = await play(scenario);
      expect(state.leftAt).not.toBeNull();
      expect(
        (state.settled?.at ?? Infinity) - (state.leftAt ?? 0),
      ).toBeLessThanOrEqual(5);
    }
  });
});
