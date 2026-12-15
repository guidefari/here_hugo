import { expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { applyPoolEvent, idlePool, PoolRun, PoolState } from "./pool-state";
import type { PoolEvent } from "./pool-state";
import { poolView } from "./pool-view";

const Message = UiSchema.TaggedEnum({ Noop: {} });

const TestPool = Html.component({
  name: "TestPoolStatus",
  props: Schema.Struct({ state: PoolState, run: PoolRun }),
  model: Schema.Struct({}),
  message: Message,
}).make({
  init: () => ({}),
  update: { Noop: ($) => $.model },
  view: (h) =>
    poolView(
      h,
      h.props.state,
      h.props.run,
      null,
      { point: () => Message.Noop(), clear: Message.Noop(), limit: () => Message.Noop() },
      { playing: true },
    ),
});

const run = (implementation: PoolRun["implementation"]): PoolRun => ({
  implementation,
  concurrency: 3,
  cancelAt: 4000,
  focus: {},
});

const stateAfter = (...events: ReadonlyArray<PoolEvent>) =>
  events.reduce(applyPoolEvent, idlePool("test", 3));

it.effect("distinguishes unwired and wired cancellation requests and preserves pause", () =>
  Effect.gen(function* () {
    const state = stateAfter(
      { type: "started" },
      { type: "begin", at: 0, id: 1, stage: "fetch" },
      { type: "pause", paused: true },
      { type: "cancel", at: 1000 },
    );
    const unwired = yield* HtmlScene.make(TestPool, { state, run: run("unwired") });
    unwired
      .expect(L.role("status"))
      .toHaveText("Paused at 1.0s. Cancelled at 1.0s. The running imports never got the signal…");
    const wired = yield* HtmlScene.make(TestPool, { state, run: run("typescript") });
    wired.expect(L.role("status")).toHaveText("Paused at 1.0s. Cancellation requested at 1.0s.");
    const stopping = applyPoolEvent(state, { type: "stopping", at: 1000, id: 1 });
    const pausedStop = yield* HtmlScene.make(TestPool, {
      state: stopping,
      run: run("typescript"),
    });
    pausedStop
      .expect(L.role("status"))
      .toHaveText("Paused at 1.0s. Stopping. Waiting for 1 import to finish stopping…");
    wired.expect(Locator.text("cancellation requested")).toExist();
    wired.expect(Locator.text("cancel pressed")).toHaveCount(0);
    wired.expect(Locator.text("Cancels automatically after 4 seconds.")).toHaveCount(0);
    const ready = yield* HtmlScene.make(TestPool, {
      state: idlePool("ready", 3),
      run: run("typescript"),
    });
    ready.expect(Locator.text("Cancels automatically after 4 seconds.")).toExist();
  }),
);

it.effect("reports late saves and settled cleanup accurately", () =>
  Effect.gen(function* () {
    const events: Array<PoolEvent> = [{ type: "started" }];
    for (const id of [1, 2, 3]) {
      events.push({ type: "begin", at: 0, id, stage: "save" });
    }
    events.push({ type: "cancel", at: 1000 });
    for (const id of [1, 2, 3]) {
      events.push({ type: "end", at: 2000, id, outcome: "done" });
    }
    events.push({ type: "settled", at: 2000, outcome: "cancelled" });
    const late = yield* HtmlScene.make(TestPool, {
      state: stateAfter(...events),
      run: run("unwired"),
    });
    late
      .expect(L.role("status"))
      .toHaveText(
        "Cancelled at 1.0s. 3 running imports saved anyway. The import returned at 2.0s.",
      );
    const stopped = stateAfter(
      { type: "started" },
      { type: "begin", at: 0, id: 1, stage: "fetch" },
      { type: "cancel", at: 1000 },
      { type: "stopping", at: 1000, id: 1 },
      { type: "end", at: 2000, id: 1, outcome: "interrupted" },
      { type: "settled", at: 2000, outcome: "cancelled" },
    );
    const settled = yield* HtmlScene.make(TestPool, { state: stopped, run: run("typescript") });
    settled
      .expect(L.role("status"))
      .toHaveText(
        "Cancelled. 0 saved; completed saves are not undone. It returned at 2.0s, after every import stopped.",
      );
    expect(stopped.outcome).toBe("cancelled");
  }),
);
