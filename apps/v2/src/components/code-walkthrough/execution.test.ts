import { expect, it } from "@effect/vitest";
import { Effect, Stream } from "effect";
import { Component, Subscription } from "effect/ui";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { CodeWalkthroughNoDeps, SyncStepUrl } from "./component";
import { applyExecutionEvent, idleExecution } from "./execution-state";
import type { InlineExecution } from "./execution-state";
import { liveExecution } from "./execution-stream";
import type { Frame } from "./schema";

const execution: InlineExecution = { demo: "typescript", mode: "disconnect", line: "consume" };
const frame: Frame = {
  title: "Consume the response",
  filename: "consume.ts",
  explanation: "Read each answer.",
  implication: "",
  docs: [],
  code: "await consume()",
  lines: [
    {
      id: "consume",
      tokens: [{ text: "await consume()", light: "#000", dark: "#fff" }],
    },
  ],
  focus: [],
  execution,
};
const subscription = (key: string) => Subscription.keyOf("live-execution", key);

const demos: ReadonlyArray<{
  readonly demo: InlineExecution["demo"];
  readonly mode?: InlineExecution["mode"];
  readonly output: string;
}> = [
  { demo: "typescript", output: "Completed:" },
  { demo: "typescript", mode: "stop", output: "Stopped:" },
  { demo: "typescript", mode: "disconnect", output: "Failed:" },
  { demo: "effect", output: "Completed:" },
  { demo: "effect", mode: "stop", output: "Stopped:" },
  { demo: "effect", mode: "disconnect", output: "Failed:" },
  { demo: "typescript", mode: "fallback", output: "Interrupted. Keep the partial answer." },
  { demo: "effect", mode: "fallback", output: "Interrupted. Keep the partial answer." },
  { demo: "search", output: "show " },
  { demo: "batching", output: "saved: On weekdays, the café closes at 6 pm." },
  { demo: "pagination", output: "product 5" },
  { demo: "progress", output: "job finished: 5 rows saved" },
  { demo: "export", output: "imported 3" },
  { demo: "polling", output: "show complete" },
  { demo: "subscription", output: "show price " },
];

it.each(demos)("lazy loads and executes $demo ($mode) through the real adapter", async (config) => {
  const events = await Effect.runPromise(
    liveExecution({ demo: config.demo, mode: config.mode, line: "consume" }).pipe(
      Stream.runCollect,
    ),
  );
  expect(events.at(-1)).toEqual({ type: "settled", outcome: "completed" });
  const output = events.flatMap((event) => (event.type === "line" ? [event.text] : [])).join("\n");
  expect(output).toContain(config.output);
});

it("runs only on consumption, streams real emitted text, and completes", async () => {
  const calls: Array<InlineExecution> = [];
  const stream = liveExecution(execution, async (config, emit) => {
    calls.push(config);
    emit("<answer>");
    emit("body closed");
  });
  expect(calls).toEqual([]);
  const events = await Effect.runPromise(Stream.runCollect(stream));
  expect(calls).toEqual([execution]);
  expect(events).toEqual([
    { type: "started" },
    { type: "line", text: "<answer>" },
    { type: "line", text: "body closed" },
    { type: "settled", outcome: "completed" },
  ]);
});

it("aborts the demo when its subscription ends and drops late output", async () => {
  const signals: Array<AbortSignal> = [];
  const events = await Effect.runPromise(
    liveExecution(execution, async (_config, emit, signal) => {
      signals.push(signal);
      emit("open");
      await new Promise<void>((resolve) => {
        signal.addEventListener(
          "abort",
          () => {
            emit("late cleanup");
            resolve();
          },
          { once: true },
        );
      });
    }).pipe(Stream.take(2), Stream.runCollect),
  );
  expect(events).toEqual([{ type: "started" }, { type: "line", text: "open" }]);
  expect(signals).toHaveLength(1);
  expect(signals[0]?.aborted).toBe(true);
});

it("turns rejected demos into a visible failure without leaking arbitrary error text", async () => {
  const events = await Effect.runPromise(
    liveExecution(execution, async () => {
      throw new Error("private error details");
    }).pipe(Stream.runCollect),
  );
  expect(events).toEqual([
    { type: "started" },
    { type: "line", text: "Demo failed. Reset and try again." },
    { type: "settled", outcome: "failed" },
  ]);
});

it("bounds output and ignores events after completion", () => {
  let state = idleExecution("run");
  for (let index = 0; index < 70; index++) {
    state = applyExecutionEvent(state, { type: "line", text: String(index) });
  }
  expect(state.lines).toHaveLength(64);
  expect(state.lines[0]).toBe("6");
  state = applyExecutionEvent(state, { type: "settled", outcome: "completed" });
  expect(applyExecutionEvent(state, { type: "line", text: "late" })).toEqual(state);
});

it.effect(
  "keeps output outside the code, resets, replays, and drops stale messages on navigation",
  () =>
    Effect.gen(function* () {
      const plain = { ...frame, title: "Next explanation", execution: undefined };
      const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
        title: "Day 4",
        frames: [frame, plain],
      });
      const log = L.role("log", { name: "Demo output" });
      scene.expect(log).toHaveText("");
      scene.expect(L.role("button", { name: "Reset demo" })).toHaveAttribute("disabled", "");
      expect(scene.subscriptions).not.toContain(subscription("0:0"));
      scene.click(L.role("button", { name: "Play" }));
      expect(scene.subscriptions).toContain(subscription("0:0"));
      scene.subscription(subscription("0:0"), {
        _tag: "ExecutionProgressed",
        key: "0:0",
        event: { type: "started" },
      });
      scene.subscription(subscription("0:0"), {
        _tag: "ExecutionProgressed",
        key: "0:0",
        event: { type: "line", text: "answer: hello" },
      });
      scene.expect(log).toHaveText("answer: hello");
      const code = scene.get(L.role("region", { name: `${frame.filename} code` }));
      expect(Locator.textOf(code)).not.toContain("answer: hello");
      scene.click(L.role("button", { name: "Reset demo" }));
      expect(scene.subscriptions).not.toContain(subscription("0:0"));
      scene.expect(log).toHaveText("");
      scene.click(L.role("button", { name: "Play" }));
      scene.subscription(subscription("0:1"), {
        _tag: "ExecutionProgressed",
        key: "0:0",
        event: { type: "line", text: "stale answer" },
      });
      scene.expect(log).toHaveText("");
      scene.subscription(subscription("0:1"), {
        _tag: "ExecutionProgressed",
        key: "0:1",
        event: { type: "started" },
      });
      scene.subscription(subscription("0:1"), {
        _tag: "ExecutionProgressed",
        key: "0:1",
        event: { type: "settled", outcome: "completed" },
      });
      scene.click(L.role("button", { name: "Play again" }));
      expect(scene.subscriptions).not.toContain(subscription("0:1"));
      expect(scene.subscriptions).toContain(subscription("0:2"));
      scene.expect(log).toHaveText("");
      scene.click(L.role("button", { name: "Next step" }));
      scene.expectExact(SyncStepUrl.make({ index: 1 })).resolve(SyncStepUrl, Component.noop);
      expect(scene.subscriptions).not.toContain(subscription("0:2"));
      scene.expect(log).toHaveCount(0);
      scene.expect(L.role("heading", { name: "Next explanation" })).toExist();
    }),
);
