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
      { primary: { kind: "idle" }, again: undefined, stop: undefined },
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

const finishCurrent = { ...run("typescript"), cancelPolicy: "finish-current" } satisfies PoolRun;

it.effect("distinguishes cancellation policies and preserves pause", () =>
  Effect.gen(function* () {
    const state = stateAfter(
      { type: "started" },
      { type: "begin", at: 0, id: 1, stage: "fetch" },
      { type: "pause", paused: true },
      { type: "cancel", at: 1000 },
    );
    const finishing = yield* HtmlScene.make(TestPool, { state, run: finishCurrent });
    finishing
      .expect(L.role("status"))
      .toHaveText(
        "Paused at 1.0s. No new imports after 1.0s. Waiting for running imports to finish…",
      );
    const wired = yield* HtmlScene.make(TestPool, { state, run: run("typescript") });
    wired.expect(L.role("status")).toHaveText("Paused at 1.0s. Cancellation requested at 1.0s.");
    const stopping = applyPoolEvent(state, { type: "stopping", at: 1000, id: 1 });
    const pausedStop = yield* HtmlScene.make(TestPool, {
      state: stopping,
      run: run("typescript"),
    });
    pausedStop.expect(L.role("status")).toHaveText("Paused at 1.0s. Waiting for 1 import to stop…");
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
      run: finishCurrent,
    });
    late
      .expect(L.role("status"))
      .toHaveText("Stopped taking new products at 1.0s. 3 imports finished by 2.0s.");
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
      .toHaveText("Cancelled. 0 of 8 saved. The batch ended at 2.0s, after every import stopped.");
    expect(stopped.outcome).toBe("cancelled");
  }),
);

it.effect("uses singular wording for a late save at concurrency one", () =>
  Effect.gen(function* () {
    const state = [
      { type: "started" },
      { type: "begin", at: 0, id: 1, stage: "save" },
      { type: "cancel", at: 1000 },
      { type: "end", at: 2000, id: 1, outcome: "done" },
      { type: "settled", at: 2000, outcome: "cancelled" },
    ] satisfies ReadonlyArray<PoolEvent>;
    const scene = yield* HtmlScene.make(TestPool, {
      state: state.reduce(applyPoolEvent, idlePool("single", 1)),
      run: { ...finishCurrent, concurrency: 1 },
    });
    scene
      .expect(L.role("status"))
      .toHaveText("Stopped taking new products at 1.0s. 1 import finished by 2.0s.");
  }),
);

it.effect("reports saves after a failure before the failure is returned", () =>
  Effect.gen(function* () {
    const state = stateAfter(
      { type: "started" },
      { type: "begin", at: 0, id: 1, stage: "fetch" },
      { type: "begin", at: 0, id: 2, stage: "save" },
      { type: "end", at: 1000, id: 1, outcome: "failed" },
      { type: "tick", at: 1400 },
    );
    const running = yield* HtmlScene.make(TestPool, { state, run: run("uncoordinated") });
    running
      .expect(L.role("status"))
      .toHaveText("Product 1 failed at 1.0s. Other workers are still running…");
    const settled = stateAfter(
      { type: "started" },
      { type: "begin", at: 0, id: 1, stage: "fetch" },
      { type: "begin", at: 0, id: 2, stage: "save" },
      { type: "end", at: 1000, id: 1, outcome: "failed" },
      { type: "end", at: 2000, id: 2, outcome: "done" },
      { type: "settled", at: 2000, outcome: "failed" },
    );
    const result = yield* HtmlScene.make(TestPool, {
      state: settled,
      run: run("uncoordinated"),
    });
    result
      .expect(L.role("status"))
      .toHaveText(
        "Product 1 failed at 1.0s. The pool reported it at 2.0s. Other workers saved 1 more in between.",
      );
  }),
);
