import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { Component } from "effect/ui";
import { Locator } from "effect/ui/testing";
import { CodeWalkthroughNoDeps, SyncStepUrl } from "./component";
import { compile } from "./compile";
import { day01Frames, day01HoverSymbols } from "./day-01";
import { STEP_EVENT } from "./url-state";
import { TYPE_DISMISS_EVENT } from "./type-dismissal";

const synced = (index: number) => SyncStepUrl.make({ index });

it.effect("explains schedule timing and links each transformation to its v4 documentation", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, { ...props, start: 6 });
    scene.expect(Locator.text('Schedule.exponential("250 millis") describes')).toExist();
    scene
      .expect(L.role("link", { name: "Schedule.exponential" }))
      .toHaveAttribute("href", "https://effect.website/docs/v4/api/effect/Schedule/#exponential");
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(synced(7)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Randomize each delay" })).toExist();
    scene
      .expect(L.role("link", { name: "Schedule.modifyDelay" }))
      .toHaveAttribute("href", "https://effect.website/docs/v4/api/effect/Schedule/#modifyDelay");
    scene.expect(L.role("link", { name: "Random.next" })).toExist();
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(synced(8)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("link", { name: "Schedule.upTo" })).toExist();
  }),
);

it.effect("navigates the explanation and code together, with bounded steps", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    scene.expect(L.role("heading", { name: "Define the shared failures" })).toExist();
    scene.expect(L.role("link", { name: "Effect.fail" })).toHaveCount(0);
    scene.expect(L.role("link", { name: "Data.TaggedError" })).toHaveCount(0);
    scene.expect(L.role("button", { name: "Previous step" })).toHaveAttribute("disabled", "");
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(synced(1)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Regular TypeScript fetch" })).toExist();
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(synced(2)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Give the failures names" })).toExist();
    scene.expect(Locator.text("So what?")).toHaveCount(0);
    scene.expect(L.role("heading", { name: "Fetch and retry" })).toHaveCount(0);
    scene.expect(L.role("button", { name: "Show complete example" })).toHaveCount(0);
    scene.click(L.role("button", { name: "Step 11: Change one caller, not the request" }));
    scene.expectExact(synced(10)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Change one caller, not the request" })).toExist();
    scene.expect(L.role("button", { name: "Next step" })).toHaveAttribute("disabled", "");
    scene.click(L.role("button", { name: "Step 5: Space the retries out" }));
    scene.expectExact(synced(4)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Space the retries out" })).toExist();
    scene
      .expect(L.role("button", { name: "Step 5: Space the retries out" }))
      .toHaveAttribute("aria-current", "step");
    expect(props.frames[4]?.code).toContain("Math.random() * 250 * 2 ** attempt");
  }),
);

it.effect("starts on the step from the URL, clamped to the lesson", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const shared = yield* HtmlScene.make(CodeWalkthroughNoDeps, { ...props, start: 4 });
    shared.expect(L.role("heading", { name: "Space the retries out" })).toExist();
    const overflow = yield* HtmlScene.make(CodeWalkthroughNoDeps, { ...props, start: 42 });
    overflow.expect(L.role("heading", { name: "Change one caller, not the request" })).toExist();
  }),
);

it.effect("back and forward restore a step without writing history", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    scene.fireCustomEvent(STEP_EVENT, { detail: 8 });
    scene.expectExact();
    scene.expect(L.role("heading", { name: "Stop after three retries" })).toExist();
    scene.fireCustomEvent(STEP_EVENT, { detail: -4 });
    scene.expect(L.role("heading", { name: "Define the shared failures" })).toExist();
    scene.fireCustomEvent(STEP_EVENT, { detail: "4" });
    scene.expectIgnored();
    scene.expect(L.role("heading", { name: "Define the shared failures" })).toExist();
  }),
);

it.effect("type hovers open on focus, switch on tap, close on Escape, and reset per step", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() =>
      compile("Fetch and retry", day01Frames, day01HoverSymbols),
    );
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, { ...props, start: 5 });
    const get = L.role("button", { name: "get" });
    const tooltip = Locator.attr("id", "walkthrough-type-tooltip");
    scene.expect(tooltip).toHaveAttribute("hidden", "");
    scene.focus(get);
    scene.expect(tooltip).toHaveText("get: (url: string) => Effect<Response, NetworkError, never>");
    scene.expect(get).toHaveAttribute("aria-describedby", "walkthrough-type-tooltip");
    scene.click(L.role("button", { name: "tryPromise" }));
    scene.expect(tooltip).toHaveText("tryPromise(…): Effect<Response, NetworkError, never>");
    scene.keydown(L.role("region", { name: "Fetch and retry" }), "Escape");
    scene.expect(tooltip).toHaveAttribute("hidden", "");
    scene.click(L.role("button", { name: "tryPromise" }));
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(synced(6)).resolve(SyncStepUrl, Component.noop);
    scene.expect(tooltip).toHaveAttribute("hidden", "");
  }),
);

it.effect("scoped outside dismissal closes the active symbol but ignores a stale key", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() =>
      compile("Fetch and retry", day01Frames, day01HoverSymbols),
    );
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      ...props,
      start: 5,
      typeDismissEvent: `${TYPE_DISMISS_EVENT}:test-player`,
    });
    const tooltip = Locator.attr("id", "walkthrough-type-tooltip");
    scene.click(L.role("button", { name: "get" }));
    scene.click(L.role("button", { name: "tryPromise" }));
    scene.fireCustomEvent(`${TYPE_DISMISS_EVENT}:test-player`, { detail: "stale-key" });
    scene.expect(tooltip).toHaveText("tryPromise(…): Effect<Response, NetworkError, never>");
    const frame = props.frames[5];
    const line = frame?.lines.find((entry) =>
      entry.tokens.some((token) => token.text === "tryPromise"),
    );
    const tokenIndex = line?.tokens.findIndex((token) => token.text === "tryPromise");
    expect(line).toBeDefined();
    scene.fireCustomEvent(`${TYPE_DISMISS_EVENT}:test-player`, {
      detail: `${line?.id}:${tokenIndex}`,
    });
    scene.expect(tooltip).toHaveAttribute("hidden", "");
  }),
);

it.effect("focus view toggles and Escape only exits it", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    const region = L.role("region", { name: "Fetch and retry" });
    scene.keydown(region, "Escape");
    scene.expectIgnored();
    scene.click(L.role("button", { name: "Focus view" }));
    scene.expect(L.role("button", { name: "Exit focus" })).toHaveAttribute("aria-pressed", "true");
    scene.keydown(region, "ArrowRight");
    scene.expectExact(synced(1)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Regular TypeScript fetch" })).toExist();
    scene.keydown(region, "Escape");
    scene.expect(L.role("button", { name: "Focus view" })).toHaveAttribute("aria-pressed", "false");
    scene.expect(L.role("heading", { name: "Regular TypeScript fetch" })).toExist();
  }),
);

it.effect("arrow keys are local and leave modifier shortcuts alone", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    const region = L.role("region", { name: "Fetch and retry" });
    scene.keydown(region, "ArrowRight");
    scene.expectExact(synced(1)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Regular TypeScript fetch" })).toExist();
    scene.keydown(region, "ArrowRight", { alt: true });
    scene.expectIgnored();
    scene.expect(L.role("heading", { name: "Regular TypeScript fetch" })).toExist();
    scene.keydown(region, "ArrowLeft");
    scene.expectExact(synced(0)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Define the shared failures" })).toExist();
  }),
);

it.effect("h and l step like the arrows, unless modified or typing", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    const region = L.role("region", { name: "Fetch and retry" });
    scene.keydown(region, "l");
    scene.expectExact(synced(1)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Regular TypeScript fetch" })).toExist();
    scene.keydown(region, "l", { ctrl: true });
    scene.expectIgnored();
    scene.keydown(region, "l", { meta: true });
    scene.expectIgnored();
    scene.keydown(region, "L");
    scene.expectIgnored();
    scene.keydown(region, "l", { editable: true });
    scene.expectIgnored();
    scene.expect(L.role("heading", { name: "Regular TypeScript fetch" })).toExist();
    scene.keydown(region, "h");
    scene.expectExact(synced(0)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Define the shared failures" })).toExist();
  }),
);
