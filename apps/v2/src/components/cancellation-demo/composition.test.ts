import { afterEach, describe, expect, it, vi } from "vitest";
import { Effect } from "effect";
import { applyTraceEvent, idleTrace } from "../code-walkthrough/trace-state";
import { importWithSession } from "../code-walkthrough/snapshots/day-03/13-effect-cleanup/src/import-with-session";
import { Session } from "../code-walkthrough/snapshots/day-03/13-effect-cleanup/src/session";
import { createImportSimulation } from "../code-walkthrough/snapshots/day-03/13-effect-cleanup/simulation/session";
import { importWithSession as importWithNativeSession } from "../code-walkthrough/snapshots/day-03/14-typescript-cleanup/src/import-with-session";
import { createImportSimulation as createNativeImportSimulation } from "../code-walkthrough/snapshots/day-03/14-typescript-cleanup/simulation/session";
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
  it.each(["imports-local", "imports-shared"] as const)(
    "releases Alice’s requests without cancelling Bob in %s",
    async (scenario) => {
      const { state, timers } = await play(scenario);
      const requests = state.segments.filter((part) => part.kind === "work");
      const bobStart = scenario === "imports-local" ? 750 : 2250;
      expect(requests.slice(0, 3).every(({ start }) => start < 750)).toBe(true);
      expect(requests).toMatchObject([
        ...["1", "2", "3"].map((lane) => ({
          lane,
          end: 2250,
          interrupted: true,
        })),
        ...["4", "5", "6"].map((lane) => ({
          lane,
          start: bobStart,
          end: bobStart + 3000,
          interrupted: false,
        })),
      ]);
      expect(state.settled?.outcome).toBe("completed");
      expect(timers).toBe(0);
    },
  );

  it("cancels both imports before restarting without leaking timers or events", async () => {
    vi.useFakeTimers();
    const lifetime = new AbortController();
    const events: Array<TraceEvent> = [];
    const done = runTrace(
      "imports-shared",
      (event) => events.push(event),
      lifetime.signal,
    );
    await vi.advanceTimersByTimeAsync(1500);
    lifetime.abort();
    const count = events.length;
    await done;
    await vi.runAllTimersAsync();
    expect(events).toHaveLength(count);
    expect(vi.getTimerCount()).toBe(0);

    const restarted = await play("imports-shared");
    expect(restarted.state.settled?.outcome).toBe("completed");
    expect(
      restarted.state.segments.filter((part) => part.kind === "work"),
    ).toHaveLength(6);
    expect(restarted.timers).toBe(0);
  });

  it("starts reviews as soon as stock loads, before details finish", async () => {
    const { state, timers } = await play("page-success");
    expect(state.settled?.outcome).toBe("completed");
    expect(state.leftAt).toBeNull();
    expect(state.segments).toMatchObject([
      { lane: "product", start: 0, end: 2500 },
      { lane: "stock", start: 0, end: 1500 },
      { lane: "reviews", start: 1500, end: 3500 },
    ]);
    expect(timers).toBe(0);
  });

  it("distinguishes the stock failure from interrupted details and queued reviews", async () => {
    const { state, timers } = await play("page-failure");
    expect(state.settled?.outcome).toBe("failed");
    expect(state.leftAt).toBeNull();
    expect(state.segments).toMatchObject([
      { lane: "product", interrupted: true, end: 1000 },
      { lane: "stock", failed: true, interrupted: false, end: 1000 },
    ]);
    expect(timers).toBe(0);
  });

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

  it.each(["cleanup", "cleanup-typescript"] as const)(
    "%s waits for session close after interruption",
    async (scenario) => {
      const { state, timers } = await play(scenario);
      expect(state.settled?.outcome).toBe("cancelled");
      expect(summarise(state)).toEqual([["work:interrupted"], ["work:done"]]);
      const [importing, closing] = state.segments;
      expect(importing?.end).toBe(state.leftAt);
      expect(closing?.start).toBe(state.leftAt);
      expect(closing?.end).toBe((state.leftAt ?? 0) + 1000);
      expect(state.settled?.at).toBe(closing?.end);
      expect(timers).toBe(0);
    },
  );

  it("waits for native cleanup even when navigation ends the trace", async () => {
    vi.useFakeTimers();
    const lifetime = new AbortController();
    const events: Array<TraceEvent> = [];
    let settled = false;
    const done = runTrace(
      "cleanup-typescript",
      (event) => events.push(event),
      lifetime.signal,
      { leadMs: 0, tickMs: 100 },
    ).then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(100);
    lifetime.abort();
    await vi.advanceTimersByTimeAsync(999);
    expect(settled).toBe(false);
    const count = events.length;
    await vi.advanceTimersByTimeAsync(1);
    await done;
    expect(settled).toBe(true);
    expect(events).toHaveLength(count);
    expect(vi.getTimerCount()).toBe(0);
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

describe("native import session lifecycle", () => {
  it.each(["success", "failure", "cancel"] as const)(
    "closes the acquired session exactly once before settling on %s",
    async (outcome) => {
      vi.useFakeTimers();
      const events: Array<string> = [];
      const simulation = createNativeImportSimulation((event) =>
        events.push(event.type),
      );
      const operations =
        outcome === "failure"
          ? {
              ...simulation,
              importProduct: async () => {
                throw new Error("import failed");
              },
            }
          : simulation;
      const controller = new AbortController();
      let settled = false;
      const result = importWithNativeSession(
        operations,
        controller.signal,
      ).then(
        () => {
          settled = true;
          return "success";
        },
        () => {
          settled = true;
          return "failure";
        },
      );
      const beforeClose = { cancel: 1200, success: 4000, failure: 0 };
      await vi.advanceTimersByTimeAsync(beforeClose[outcome]);
      if (outcome === "cancel") {
        controller.abort();
        await vi.advanceTimersByTimeAsync(0);
      }
      expect(simulation.session.state).toBe("open");
      expect(simulation.session.closeCount).toBe(1);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(999);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(await result).toBe(outcome === "success" ? "success" : "failure");
      expect(simulation.session.state).toBe("closed");
      expect(simulation.session.closeCount).toBe(1);
      expect(events.filter((event) => event === "closed")).toHaveLength(1);
    },
  );
});

describe("import session lifecycle", () => {
  it.each(["success", "failure", "cancel"] as const)(
    "closes the acquired session once on %s",
    async (outcome) => {
      vi.useFakeTimers();
      const events: Array<string> = [];
      const simulation = createImportSimulation((event) => {
        events.push(
          event.type === "begin" || event.type === "end"
            ? `${event.type}:${event.lane}`
            : event.type,
        );
      });
      const dependencies =
        outcome === "failure"
          ? {
              ...simulation,
              importProduct: () => Effect.fail(new Error("import failed")),
            }
          : simulation;
      const controller = new AbortController();
      const result = Effect.runPromiseExit(
        importWithSession.pipe(Effect.provideService(Session, dependencies)),
        {
          signal: controller.signal,
        },
      );
      await vi.advanceTimersByTimeAsync(outcome === "cancel" ? 1200 : 0);
      expect(simulation.session.state).toBe("open");
      if (outcome === "cancel") {
        controller.abort();
        await vi.advanceTimersByTimeAsync(0);
        expect(events).toContain("end:importing");
        expect(events).toContain("begin:close session");
        expect(simulation.session.state).toBe("open");
      }
      await vi.runAllTimersAsync();
      const exit = await result;
      expect(exit._tag).toBe(outcome === "success" ? "Success" : "Failure");
      expect(simulation.session.state).toBe("closed");
      expect(simulation.session.closeCount).toBe(1);
      expect(events.filter((event) => event === "closed")).toHaveLength(1);
    },
  );
});
