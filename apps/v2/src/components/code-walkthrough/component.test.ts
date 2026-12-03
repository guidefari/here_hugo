import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { Component } from "effect/ui";
import { Locator } from "effect/ui/testing";
import { CodeWalkthroughNoDeps, SyncStepUrl } from "./component";
import { compile } from "./compile";
import { day01Frames, day01HoverSymbols } from "./day-01";
import { STEP_EVENT } from "./url-state";

const synced = (index: number) => SyncStepUrl.make({ index });

it.effect("navigates the explanation and code together, with bounded steps", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    scene.expect(L.role("heading", { name: "Start with a GET" })).toExist();
    scene.expect(L.role("button", { name: "Previous step" })).toHaveAttribute("disabled", "");
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(synced(1)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Give the failures names" })).toExist();
    scene.expect(Locator.text("So what?")).toHaveCount(0);
    scene.expect(L.role("heading", { name: "Fetch and retry" })).toHaveCount(0);
    scene.expect(L.role("button", { name: "Show complete example" })).toHaveCount(0);
    scene.click(L.role("button", { name: "Step 8: Change one caller, not the request" }));
    scene.expectExact(synced(7)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Change one caller, not the request" })).toExist();
    scene.expect(L.role("button", { name: "Next step" })).toHaveAttribute("disabled", "");
    scene.click(L.role("button", { name: "Step 4: Space the retries out" }));
    scene.expectExact(synced(3)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Space the retries out" })).toExist();
    scene
      .expect(L.role("button", { name: "Step 4: Space the retries out" }))
      .toHaveAttribute("aria-current", "step");
    expect(props.frames[3]?.code).toContain("Math.random() * 250 * 2 ** attempt");
  }),
);

it.effect("starts on the step from the URL, clamped to the lesson", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const shared = yield* HtmlScene.make(CodeWalkthroughNoDeps, { ...props, start: 3 });
    shared.expect(L.role("heading", { name: "Space the retries out" })).toExist();
    const overflow = yield* HtmlScene.make(CodeWalkthroughNoDeps, { ...props, start: 42 });
    overflow.expect(L.role("heading", { name: "Change one caller, not the request" })).toExist();
  }),
);

it.effect("back and forward restore a step without writing history", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    scene.fireCustomEvent(STEP_EVENT, { detail: 5 });
    scene.expectExact();
    scene.expect(L.role("heading", { name: "Keep the policy separate" })).toExist();
    scene.fireCustomEvent(STEP_EVENT, { detail: -4 });
    scene.expect(L.role("heading", { name: "Start with a GET" })).toExist();
    scene.fireCustomEvent(STEP_EVENT, { detail: "4" });
    scene.expectIgnored();
    scene.expect(L.role("heading", { name: "Start with a GET" })).toExist();
  }),
);

it.effect("type hovers open on focus and tap, close on blur and Escape, and reset per step", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() =>
      compile("Fetch and retry", day01Frames, day01HoverSymbols),
    );
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, { ...props, start: 4 });
    const get = L.role("button", { name: "get" });
    const tooltip = Locator.attr("id", "walkthrough-type-tooltip");
    scene.expect(tooltip).toHaveAttribute("hidden", "");
    scene.focus(get);
    scene.expect(tooltip).toHaveText("get: (url: string) => Effect<Response, NetworkError, never>");
    scene.expect(get).toHaveAttribute("aria-describedby", "walkthrough-type-tooltip");
    scene.blur(get);
    scene.expect(tooltip).toHaveAttribute("hidden", "");
    scene.click(L.role("button", { name: "tryPromise" }));
    scene.expect(tooltip).toHaveText("tryPromise(…): Effect<Response, NetworkError, never>");
    scene.keydown(L.role("region", { name: "Fetch and retry" }), "Escape");
    scene.expect(tooltip).toHaveAttribute("hidden", "");
    scene.click(L.role("button", { name: "tryPromise" }));
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(synced(5)).resolve(SyncStepUrl, Component.noop);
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
    scene.expect(L.role("heading", { name: "Give the failures names" })).toExist();
    scene.keydown(region, "Escape");
    scene.expect(L.role("button", { name: "Focus view" })).toHaveAttribute("aria-pressed", "false");
    scene.expect(L.role("heading", { name: "Give the failures names" })).toExist();
  }),
);

it.effect("arrow keys are local and leave modifier shortcuts alone", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    const region = L.role("region", { name: "Fetch and retry" });
    scene.keydown(region, "ArrowRight");
    scene.expectExact(synced(1)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Give the failures names" })).toExist();
    scene.keydown(region, "ArrowRight", { alt: true });
    scene.expectIgnored();
    scene.expect(L.role("heading", { name: "Give the failures names" })).toExist();
    scene.keydown(region, "ArrowLeft");
    scene.expectExact(synced(0)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Start with a GET" })).toExist();
  }),
);

it.effect("h and l step like the arrows, unless modified or typing", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    const region = L.role("region", { name: "Fetch and retry" });
    scene.keydown(region, "l");
    scene.expectExact(synced(1)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Give the failures names" })).toExist();
    scene.keydown(region, "l", { ctrl: true });
    scene.expectIgnored();
    scene.keydown(region, "l", { meta: true });
    scene.expectIgnored();
    scene.keydown(region, "L");
    scene.expectIgnored();
    scene.keydown(region, "l", { editable: true });
    scene.expectIgnored();
    scene.expect(L.role("heading", { name: "Give the failures names" })).toExist();
    scene.keydown(region, "h");
    scene.expectExact(synced(0)).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Start with a GET" })).toExist();
  }),
);
