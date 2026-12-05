import { afterEach, expect, it, vi } from "vitest";
import { runPool } from "../concurrency-demo/run";
import { applyPoolEvent, idlePool } from "./pool-state";
import type { PoolEvent } from "./pool-state";

afterEach(() => vi.useRealTimers());

it.each(["typescript", "effect"] as const)(
  "%s: a failed product stops its siblings and never starts the rest",
  async (implementation) => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"],
    });
    const events: Array<PoolEvent> = [];
    const done = runPool(
      { implementation, concurrency: 3, focus: {}, fail: { id: 5, afterMs: 1000 } },
      (event) => events.push(event),
      { lifetime: new AbortController().signal, cancel: new AbortController().signal },
    );
    await vi.runAllTimersAsync();
    await done;
    const state = events.reduce(applyPoolEvent, idlePool("test", 3));
    expect(state.outcome).toBe("failed");
    expect(state.products.map((product) => product.phase)).toEqual([
      "saved",
      "saved",
      "saved",
      "interrupted",
      "failed",
      "interrupted",
      "waiting",
      "waiting",
    ]);
    expect(vi.getTimerCount()).toBe(0);
  },
);
