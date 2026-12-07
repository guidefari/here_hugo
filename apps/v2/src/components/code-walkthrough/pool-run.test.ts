import { afterEach, expect, it, vi } from "vitest";
import { runPool } from "../concurrency-demo/run";
import { applyPoolEvent, idlePool } from "./pool-state";
import type { PoolEvent } from "./pool-state";

afterEach(() => vi.useRealTimers());

for (const implementation of ["typescript", "effect"] as const) {
  it.each(["cancelled", "failed"] as const)(
    `${implementation}: %s waits for active imports to stop`,
    async (outcome) => {
      vi.useFakeTimers({
        toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"],
      });
      const events: Array<PoolEvent> = [];
      const done = runPool(
        {
          implementation,
          concurrency: 3,
          focus: {},
          ...(outcome === "cancelled" ? { cancelAt: 4000 } : { fail: { id: 5, afterMs: 1000 } }),
        },
        (event) => events.push(event),
        { lifetime: new AbortController().signal, cancel: new AbortController().signal },
      );
      await vi.runAllTimersAsync();
      await done;
      const state = events.reduce(applyPoolEvent, idlePool("test", 3));
      expect(state.outcome).toBe(outcome);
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
      const lastStop = Math.max(
        ...state.segments.filter((segment) => segment.stopping !== null).map(({ end }) => end ?? 0),
      );
      expect(state.settledAt).toBeGreaterThanOrEqual(lastStop);
    },
  );
}
