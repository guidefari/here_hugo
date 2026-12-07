import { createServer } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { make as effect } from "./effect";
import { make as typescript } from "./typescript";
import { simulatedNetwork, sleep } from "./network";
import { examples, runScenario, teachingTiming } from "./scenario";
import type { ExampleId, LeaveDuring, ScenarioEvent } from "./scenario";

const fakeTimers = () =>
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
      "performance",
    ],
  });

afterEach(() => vi.useRealTimers());

async function play(example: ExampleId, leave: LeaveDuring) {
  fakeTimers();
  const events: Array<ScenarioEvent> = [];
  const lifetime = new AbortController();
  const done = runScenario(
    { example, leave },
    (event) => events.push(event),
    lifetime.signal,
  );
  await vi.runAllTimersAsync();
  await done;
  const significant = events.filter((event) => event.type !== "tick");
  const left = significant.find((event) => event.type === "left");
  const settled = significant.find((event) => event.type === "settled");
  return {
    events: significant,
    requests: significant.filter((event) => event.type === "request").length,
    outcome: settled?.type === "settled" ? settled.outcome : undefined,
    stopDelay:
      settled && left && "at" in settled && "at" in left
        ? settled.at - left.at
        : undefined,
    timers: vi.getTimerCount(),
  };
}

describe("teaching scenarios", () => {
  it.each([
    ["original", "request", "completed", 2],
    ["original", "wait", "completed", 2],
    ["fetch-only", "request", "cancelled", 1],
    ["fetch-only", "wait", "cancelled", 1],
    ["typescript", "request", "cancelled", 1],
    ["typescript", "wait", "cancelled", 1],
    ["effect", "request", "cancelled", 1],
    ["effect", "wait", "cancelled", 1],
  ] as const)(
    "%s, caller leaves during the %s",
    async (example, leave, outcome, requests) => {
      const result = await play(example, leave);
      expect(result.outcome).toBe(outcome);
      expect(result.requests).toBe(requests);
      expect(result.timers).toBe(0);
    },
  );

  it("only the fetch-only loop keeps waiting after the caller leaves", async () => {
    const waitAfterLeave = teachingTiming.leaveAfterMs;
    const fetchOnly = await play("fetch-only", "wait");
    expect(fetchOnly.stopDelay).toBe(3000 - waitAfterLeave);
    for (const example of ["typescript", "effect"] as const) {
      expect((await play(example, "wait")).stopDelay).toBe(0);
    }
  });

  it("the original sends a whole second request after the caller leaves", async () => {
    const { events } = await play("original", "wait");
    const left = events.findIndex((event) => event.type === "left");
    const second = events.findIndex(
      (event) => event.type === "request" && event.attempt === 2,
    );
    expect(left).toBeGreaterThan(-1);
    expect(second).toBeGreaterThan(left);
  });

  it.each(
    Object.keys(examples).filter((id): id is ExampleId => id in examples),
  )(
    "disposing the lifetime stops %s mid-run and emits nothing more",
    async (example) => {
      fakeTimers();
      const events: Array<ScenarioEvent> = [];
      const lifetime = new AbortController();
      const done = runScenario(
        { example, leave: "wait" },
        (event) => events.push(event),
        lifetime.signal,
      );
      await vi.advanceTimersByTimeAsync(teachingTiming.leadMs + 1900);
      lifetime.abort();
      const seen = events.length;
      await vi.runAllTimersAsync();
      await done;
      expect(events).toHaveLength(seen);
      expect(vi.getTimerCount()).toBe(0);
    },
  );
});

it("sleep rejects at once for an aborted signal", async () => {
  const caller = new AbortController();
  caller.abort();
  await expect(sleep(1000, { signal: caller.signal })).rejects.toBe(
    caller.signal.reason,
  );
});

it("the simulated network answers 503 and then 200", async () => {
  fakeTimers();
  const network = simulatedNetwork(new AbortController().signal, () => {});
  const first = network.fetch("/");
  await vi.runAllTimersAsync();
  const second = network.fetch("/");
  await vi.runAllTimersAsync();
  expect([(await first).status, (await second).status]).toEqual([503, 200]);
});

it.each([
  ["typescript", typescript],
  ["effect", effect],
] as const)(
  "%s forwards cancellation to a real HTTP fetch",
  async (_name, make) => {
    const caller = new AbortController();
    const received = Promise.withResolvers<void>();
    const server = createServer(() => received.resolve());
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected loopback address");
    }
    const getWithRetry = make({
      fetch: (_url, init) =>
        fetch(`http://127.0.0.1:${address.port}/product`, {
          signal: init?.signal ?? null,
        }),
      sleep: (ms, init) =>
        sleep(ms, init?.signal ? { signal: init.signal } : {}),
    });
    try {
      const pending = getWithRetry("/product", caller.signal).then(
        () => "completed",
        () => "cancelled",
      );
      await received.promise;
      caller.abort();
      expect(await pending).toBe("cancelled");
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  },
);
