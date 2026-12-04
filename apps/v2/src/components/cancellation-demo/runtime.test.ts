import { createServer } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { run as original } from "./original";
import { run as fetchOnly } from "./fetch-only";
import { run as typescript } from "./typescript";
import { run as effect } from "./effect";
import { fixture, sleep } from "./runtime";
import type { Demo, Event, Runner } from "./runtime";

const implementations: ReadonlyArray<readonly [string, Runner]> = [
  ["original", original],
  ["fetch-only", fetchOnly],
  ["typescript", typescript],
  ["effect", effect],
];

afterEach(() => vi.useRealTimers());

describe.each(implementations)("%s runner", (_name, run) => {
  it("retries a 503 and completes normally", async () => {
    vi.useFakeTimers();
    const events: Array<Event> = [];
    const demo = fixture((event) => events.push(event), new AbortController().signal);
    const pending = run(demo, {});
    await vi.runAllTimersAsync();
    expect((await pending).status).toBe(200);
    expect(events.filter((event) => event.phase === "fetch")).toHaveLength(2);
  });
});

describe.each(implementations.filter(([name]) => name !== "original"))(
  "%s cancellation",
  (name, run) => {
    it("aborts an in-flight request without retrying it", async () => {
      vi.useFakeTimers();
      const caller = new AbortController();
      const events: Array<Event> = [];
      const demo = fixture((event) => events.push(event), new AbortController().signal);
      const pending = run(demo, { signal: caller.signal }).then(
        () => "completed",
        () => "cancelled",
      );
      await vi.advanceTimersByTimeAsync(100);
      caller.abort();
      await vi.runAllTimersAsync();
      expect(await pending).toBe("cancelled");
      expect(events.filter((event) => event.phase === "fetch")).toHaveLength(1);
      expect(events.some((event) => event.phase === "aborted")).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("makes the fetch-only backoff gap observable", async () => {
      vi.useFakeTimers();
      const caller = new AbortController();
      const events: Array<Event> = [];
      let settled = false;
      const demo = fixture((event) => events.push(event), new AbortController().signal);
      const pending = run(demo, { signal: caller.signal }).then(
        () => {
          settled = true;
          return "completed";
        },
        () => {
          settled = true;
          return "cancelled";
        },
      );
      await vi.advanceTimersByTimeAsync(1601);
      expect(events.at(-1)?.phase).toBe("backoff");
      caller.abort();
      await vi.advanceTimersByTimeAsync(1);
      expect(settled).toBe(name !== "fetch-only");
      await vi.runAllTimersAsync();
      expect(await pending).toBe("cancelled");
      expect(events.filter((event) => event.phase === "fetch")).toHaveLength(1);
      expect(vi.getTimerCount()).toBe(0);
    });
  },
);

it("shows the original continuing after the caller leaves during backoff", async () => {
  vi.useFakeTimers();
  const caller = new AbortController();
  const events: Array<Event> = [];
  const demo = fixture((event) => events.push(event), new AbortController().signal);
  const pending = original(demo);
  await vi.advanceTimersByTimeAsync(1601);
  caller.abort();
  await vi.runAllTimersAsync();
  expect((await pending).status).toBe(200);
  expect(events.filter((event) => event.phase === "fetch")).toHaveLength(2);
});

it.each(implementations)(
  "disposes %s timers even when caller cancellation is deliberately missing",
  async (_name, run) => {
    vi.useFakeTimers();
    const lifetime = new AbortController();
    const demo = fixture(() => {}, lifetime.signal);
    const pending = run(demo, {}).then(
      () => "completed",
      () => "disposed",
    );
    await vi.advanceTimersByTimeAsync(1601);
    lifetime.abort();
    await vi.runAllTimersAsync();
    expect(await pending).toBe("disposed");
    expect(vi.getTimerCount()).toBe(0);
  },
);

it("sleep honours an already-aborted signal", async () => {
  const caller = new AbortController();
  caller.abort();
  await expect(sleep(1000, { signal: caller.signal })).rejects.toBe(caller.signal.reason);
});

it.each(implementations.filter(([name]) => name === "typescript" || name === "effect"))(
  "%s forwards cancellation to a real HTTP fetch",
  async (_name, run) => {
    const caller = new AbortController();
    const lifetime = new AbortController();
    const received = Promise.withResolvers<void>();
    const server = createServer(() => received.resolve());
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected loopback address");
    }
    const demo: Demo = {
      emit: () => {},
      lifetime: lifetime.signal,
      backoffMs: 10,
      fetch: (_url, options) =>
        fetch(`http://127.0.0.1:${address.port}/product`, {
          signal: options?.signal ?? null,
        }),
    };
    try {
      const pending = run(demo, { signal: caller.signal }).then(
        () => "completed",
        () => "cancelled",
      );
      await received.promise;
      caller.abort();
      expect(await pending).toBe("cancelled");
    } finally {
      lifetime.abort();
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  },
);
