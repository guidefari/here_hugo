import { getEventListeners } from "node:events";
import { afterEach, expect, it, vi } from "vitest";
import { sleep } from "./network";

afterEach(() => vi.useRealTimers());

it("removes the abort listener when the wait finishes", async () => {
  vi.useFakeTimers();
  const controller = new AbortController();
  const waiting = sleep(100, { signal: controller.signal });
  await vi.runAllTimersAsync();
  await waiting;
  expect(getEventListeners(controller.signal, "abort")).toHaveLength(0);
  expect(vi.getTimerCount()).toBe(0);
});

it("removes the timer and listener when cancelled", async () => {
  vi.useFakeTimers();
  const controller = new AbortController();
  const waiting = sleep(100, { signal: controller.signal });
  const rejected = waiting.catch((error: unknown) => error);
  controller.abort();
  expect(await rejected).toBe(controller.signal.reason);
  expect(getEventListeners(controller.signal, "abort")).toHaveLength(0);
  expect(vi.getTimerCount()).toBe(0);
});
