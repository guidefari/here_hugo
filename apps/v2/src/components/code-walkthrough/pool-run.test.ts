import { afterEach, vi } from "vitest";
import { expect, it } from "@effect/vitest";
import { Effect, Fiber } from "effect";
import { runPool } from "../concurrency-demo/run";
import { applyPoolEvent, idlePool, poolResult } from "./pool-state";
import type { PoolEvent } from "./pool-state";

afterEach(() => vi.useRealTimers());

for (const implementation of ["typescript", "effect"] as const) {
  it.effect(`${implementation}: report product 5's failure after saving the other seven`, () =>
    Effect.gen(function* () {
      vi.useFakeTimers({
        toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"],
      });
      const events: Array<PoolEvent> = [];
      const done = yield* runPool(
        {
          implementation,
          concurrency: 3,
          focus: {},
          fail: { id: 5, afterMs: 1000, policy: "continue" },
        },
        (event) => events.push(event),
        { lifetime: new AbortController().signal, cancel: new AbortController().signal },
      ).pipe(Effect.forkChild);
      yield* Effect.promise(() => vi.runAllTimersAsync());
      yield* Fiber.join(done);
      const state = events.reduce(applyPoolEvent, idlePool("test", 3));
      expect(state.outcome).toBe("failed");
      expect(poolResult(state)).toEqual({
        saved: [1, 2, 3, 4, 6, 7, 8],
        failed: [5],
        remaining: [],
      });
      expect(events.at(-1)?.type).toBe("settled");
      if (implementation === "effect") {
        const failure = state.segments.find((segment) => segment.id === 5);
        const next = state.segments.find((segment) => segment.id === 7);
        expect(next?.start).toBe(failure?.end);
      }
      expect(vi.getTimerCount()).toBe(0);
    }),
  );
  it.effect(`${implementation}: finish current imports without starting another`, () =>
    Effect.gen(function* () {
      vi.useFakeTimers({
        toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"],
      });
      const events: Array<PoolEvent> = [];
      const done = yield* runPool(
        {
          implementation,
          concurrency: 3,
          focus: {},
          cancelAt: 4000,
          cancelPolicy: "finish-current",
        },
        (event) => events.push(event),
        { lifetime: new AbortController().signal, cancel: new AbortController().signal },
      ).pipe(Effect.forkChild);
      yield* Effect.promise(() => vi.runAllTimersAsync());
      yield* Fiber.join(done);
      const state = events.reduce(applyPoolEvent, idlePool("test", 3));
      expect(state.outcome).toBe("cancelled");
      expect(poolResult(state)).toEqual({
        saved: [1, 2, 3, 4, 5, 6],
        failed: [],
        remaining: [7, 8],
      });
      expect(state.segments.some((segment) => segment.id > 6)).toBe(false);
      const saves = state.segments.filter(
        (segment) => segment.stage === "save" && segment.start > 4000,
      );
      expect(saves.map((segment) => segment.id).sort((a, b) => a - b)).toEqual([4, 5, 6]);
      for (const save of saves) {
        expect(state.settledAt).toBeGreaterThanOrEqual(save.end ?? Infinity);
      }
      expect(vi.getTimerCount()).toBe(0);
    }),
  );
  it.effect.each(["cancelled", "failed"] as const)(
    `${implementation}: %s waits for active imports to stop`,
    (outcome) =>
      Effect.gen(function* () {
        vi.useFakeTimers({
          toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"],
        });
        const events: Array<PoolEvent> = [];
        const done = yield* runPool(
          {
            implementation,
            concurrency: 3,
            focus: {},
            ...(outcome === "cancelled"
              ? { cancelAt: 4000 }
              : { fail: { id: 5, afterMs: 1000, policy: "stop" } }),
          },
          (event) => events.push(event),
          { lifetime: new AbortController().signal, cancel: new AbortController().signal },
        ).pipe(Effect.forkChild);
        yield* Effect.promise(() => vi.runAllTimersAsync());
        yield* Fiber.join(done);
        const state = events.reduce(applyPoolEvent, idlePool("test", 3));
        expect(state.outcome).toBe(outcome);
        const fourth = state.segments.find(({ id }) => id === 4);
        const saves = state.segments.filter(({ stage }) => stage === "save");
        expect(saves.map(({ id }) => id)).toEqual([2, 1, 3]);
        expect(fourth?.start).toBe(saves[0]?.end);
        expect(fourth?.start).toBeLessThan(saves[1]?.end ?? 0);
        expect(state.products.map((product) => product.phase)).toEqual([
          "saved",
          "saved",
          "saved",
          "interrupted",
          outcome === "failed" ? "failed" : "interrupted",
          "interrupted",
          "waiting",
          "waiting",
        ]);
        expect(vi.getTimerCount()).toBe(0);
        const interrupted = state.segments.filter((segment) => segment.stopping !== null);
        expect(interrupted).toHaveLength(outcome === "failed" ? 2 : 3);
        for (const segment of interrupted) {
          expect(segment.end).toBe(segment.stopping);
        }
        const lastStop = Math.max(...interrupted.map(({ end }) => end ?? 0));
        expect(state.settledAt).toBeGreaterThanOrEqual(lastStop);
      }),
  );
}
