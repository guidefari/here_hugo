import { Effect, Stream } from "effect";
import { expect, it } from "vitest";
import { runDemo } from "../day-04-demos";
import { answer } from "./day-04/11-recovery/src/retry";
import { snapshotRunner } from "./run-snapshot";

const run = snapshotRunner();

it.concurrent("resubscribes to the same reply and saves a manual retry separately", async () => {
  const lines = await run("day-04/11-recovery");
  expect(
    lines.filter((line) => line === "Server: started generation"),
  ).toHaveLength(1);
  expect(
    lines.slice(
      lines.indexOf("Browser offline"),
      lines.indexOf("Provider fails during generation") - 1,
    ),
  ).toEqual([
    "Browser offline",
    "Server: saved more text",
    "Reconnected to the same reply",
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
