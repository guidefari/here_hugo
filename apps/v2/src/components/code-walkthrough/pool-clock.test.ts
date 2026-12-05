import { afterEach, expect, it, vi } from "vitest";
import { pausableClock } from "../concurrency-demo/clock";

afterEach(() => vi.useRealTimers());

it("holds sleeps and time while paused, then resumes the remainder", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  const clock = pausableClock();
  let woke = false;
  void clock.sleep(1000, { signal: new AbortController().signal }).then(() => {
    woke = true;
  });
  await vi.advanceTimersByTimeAsync(400);
  clock.pause();
  await vi.advanceTimersByTimeAsync(5000);
  expect(woke).toBe(false);
  expect(clock.now()).toBe(400);
  clock.resume();
  await vi.advanceTimersByTimeAsync(599);
  expect(woke).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(woke).toBe(true);
  expect(clock.now()).toBe(1000);
});

it("rejects a paused sleep when its signal aborts", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  const clock = pausableClock();
  const controller = new AbortController();
  const sleeping = clock.sleep(1000, { signal: controller.signal });
  clock.pause();
  controller.abort(new Error("stop"));
  await expect(sleeping).rejects.toThrow("stop");
  expect(vi.getTimerCount()).toBe(0);
});
