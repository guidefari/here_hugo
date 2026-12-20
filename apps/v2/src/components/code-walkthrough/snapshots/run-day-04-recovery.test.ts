import { Effect, Stream } from "effect";
import { expect, it } from "vitest";
import { runDemo } from "../day-04-demos";
import { makeHandler } from "./day-04/11-recovery/src/requests";
import { answer } from "./day-04/11-recovery/src/retry";
import { snapshotRunner } from "./run-snapshot";

const run = snapshotRunner();

it.concurrent("shares one generation across duplicate starts and late subscribers", async () => {
  const lines: Array<string> = [];
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const handle = yield* makeHandler((line) => lines.push(line));
        const path = "/replies/1";
        const start = () => handle("POST", path);
        const watch = async () => (await handle("GET", path)).text();
        yield* Effect.promise(() => Promise.all([start(), start()]));
        const first = yield* Effect.promise(watch);
        const late = yield* Effect.promise(watch);
        expect(first.trim().split("\n")).toHaveLength(3);
        expect(late).toBe('"On weekdays, the café closes at 6 pm."\n');
      }),
    ),
  );
  expect(
    lines.filter((line) => line === "Server: started generation"),
  ).toHaveLength(1);
}, 10_000);

it.concurrent("resubscribes to the same reply and saves a manual retry separately", async () => {
  const lines = await run("day-04/11-recovery");
  expect(
    lines.filter((line) => line === "Server: started generation"),
  ).toHaveLength(1);
  expect(lines.filter((line) => line.endsWith("/replies/1"))).toEqual([
    "POST /replies/1",
    "GET /replies/1",
    "GET /replies/1",
  ]);
  expect(lines).toContain("Browser offline");
  expect(
    lines.slice(
      lines.indexOf("Server: subscriber left"),
      lines.indexOf("Provider fails during generation") - 1,
    ),
  ).toEqual([
    "Server: subscriber left",
    "Server: saved more text",
    "Reconnected to the same reply",
    "GET /replies/1",
    "Screen: On weekdays, the café closes",
    "Screen: On weekdays, the café closes at 6 pm.",
  ]);
  expect(lines.slice(-2)).toEqual([
    "Saved reply 1 (failed): On weekdays, the café closes",
    "Saved reply 2 (complete): The café closes at 6 pm on weekdays.",
  ]);
}, 20_000);

it("never requests a retry for a complete answer", async () => {
  const replies = await Effect.runPromise(
    answer(
      () => Stream.make("Done"),
      Effect.die("Unexpected retry"),
      () => {},
    ),
  );
  expect(replies).toEqual([{ id: 1, status: "complete", text: "Done" }]);
});

it.concurrent.each(["reconnect", "retry"] as const)(
  "cancels the inline %s demo without starting more work",
  async (demo) => {
    const controller = new AbortController();
    const lines: Array<string> = [];
    const stop =
      demo === "reconnect"
        ? "Browser offline"
        : "Provider disconnected. Reply 1 is incomplete.";
    const running = runDemo(
      { demo, line: "test" },
      (line) => {
        lines.push(line);
        if (line === stop) {
          controller.abort();
        }
      },
      controller.signal,
    );
    await expect(running).rejects.toBeDefined();
    expect(lines.at(-1)).toBe(stop);
  },
  10_000,
);
