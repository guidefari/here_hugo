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
import { navigationGroups } from "./navigation";

const synced = (index: number) => SyncStepUrl.make({ index });
const stepIndex = (title: string) => {
  const index = day01Frames.findIndex((frame) => frame.title === title);
  if (index < 0) {
    throw new Error(`Missing lesson step: ${title}`);
  }
  return index;
};
const stepButton = (title: string) =>
  L.role("button", { name: `Step ${stepIndex(title) + 1}: ${title}` });
const paragraph = (id: string) => Locator.attr("data-prose-id", id);
const jumpTo = (scene: HtmlScene.Steps<typeof CodeWalkthroughNoDeps>, title: string) => {
  const index = stepIndex(title);
  const group = navigationGroups(day01Frames).find(
    (group) => index >= group.start && index < group.end,
  );
  if (!group) {
    throw new Error(`Missing section for ${title}`);
  }
  scene.fire(
    L.role("button", { name: `Go to section: ${group.label}`, hidden: true }),
    "click",
    {},
  );
  scene.expectExact(synced(group.start)).resolve(SyncStepUrl, Component.noop);
  scene.click(stepButton(title));
};

it.effect(
  "adds status and connection handling with cumulative prose, and removes both going back",
  () =>
    Effect.gen(function* () {
      const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
      const bare = props.frames[stepIndex("Regular TypeScript fetch")];
      const checked = props.frames[stepIndex("Check the response")];
      const caught = props.frames[stepIndex("Handle a failed connection")];
      if (!bare || !checked || !caught) {
        throw new Error("Missing plain fetch frames");
      }
      const [first, second, third] = caught.prose ?? [];
      if (!first || !second || !third) {
        throw new Error("Missing plain fetch paragraphs");
      }
      expect(bare.group).toBe("plain-fetch");
      expect(checked.group).toBe(bare.group);
      expect(caught.group).toBe(bare.group);
      expect(bare.prose).toEqual([first]);
      expect(checked.prose).toEqual([first, second]);
      expect(caught.prose).toEqual([first, second, third]);
      expect(bare.code).toContain("await fetch(url)");
      expect(bare.code).not.toContain("response.ok");
      expect(bare.code).not.toContain(".catch(");
      expect(checked.code).toContain("if (!response.ok) throw new HttpError(response.status)");
      expect(checked.code).not.toContain(".catch(");
      expect(caught.code).toContain("if (!response.ok) throw new HttpError(response.status)");
      expect(caught.code).toContain(".catch((cause: unknown)");
      expect(caught.code).toContain('throw new NetworkError("Fetch failed", { cause })');
      const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
        ...props,
        start: stepIndex(bare.title),
      });
      const statusLine = Locator.and(
        Locator.attr("aria-hidden", "false"),
        Locator.text("if (!response.ok)"),
      );
      const connectionLine = Locator.and(
        Locator.attr("aria-hidden", "false"),
        Locator.text("fetch(url).catch"),
      );
      const expectStep = (title: string, count: number, status: boolean, connection: boolean) => {
        scene.expect(L.role("heading", { name: title })).toExist();
        scene.expect(Locator.attr("class", "walkthrough-prose")).toHaveCount(1);
        scene.expect(paragraph(first.id)).toHaveText(first.text);
        scene.expect(paragraph(second.id)).toHaveCount(count >= 2 ? 1 : 0);
        scene.expect(paragraph(third.id)).toHaveCount(count >= 3 ? 1 : 0);
        if (count >= 2) {
          scene.expect(paragraph(second.id)).toHaveText(second.text);
        }
        if (count >= 3) {
          scene.expect(paragraph(third.id)).toHaveText(third.text);
        }
        scene.expect(statusLine).toHaveCount(status ? 1 : 0);
        scene.expect(connectionLine).toHaveCount(connection ? 1 : 0);
      };
      expectStep(bare.title, 1, false, false);
      scene.click(L.role("button", { name: "Next step" }));
      scene.expectExact(synced(stepIndex(checked.title))).resolve(SyncStepUrl, Component.noop);
      expectStep(checked.title, 2, true, false);
      scene.click(L.role("button", { name: "Next step" }));
      scene.expectExact(synced(stepIndex(caught.title))).resolve(SyncStepUrl, Component.noop);
      expectStep(caught.title, 3, true, true);
      scene.click(L.role("button", { name: "Previous step" }));
      scene.expectExact(synced(stepIndex(checked.title))).resolve(SyncStepUrl, Component.noop);
      expectStep(checked.title, 2, true, false);
      scene.click(L.role("button", { name: "Previous step" }));
      scene.expectExact(synced(stepIndex(bare.title))).resolve(SyncStepUrl, Component.noop);
      expectStep(bare.title, 1, false, false);
    }),
);

it.effect("explains schedule timing and links each transformation to its v4 documentation", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      ...props,
      start: stepIndex("Start the backoff at 250ms"),
    });
    scene.expect(Locator.text('Schedule.exponential("250 millis") starts')).toExist();
    scene
      .expect(L.role("link", { name: "Schedule.exponential" }))
      .toHaveAttribute("href", "https://effect.website/docs/v4/api/effect/Schedule/#exponential");
    scene.click(L.role("button", { name: "Next step" }));
    scene
      .expectExact(synced(stepIndex("Randomize each delay")))
      .resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Randomize each delay" })).toExist();
    scene
      .expect(L.role("link", { name: "Schedule.modifyDelay" }))
      .toHaveAttribute("href", "https://effect.website/docs/v4/api/effect/Schedule/#modifyDelay");
    scene.expect(L.role("link", { name: "Random.nextBetween" })).toExist();
    scene.click(L.role("button", { name: "Next step" }));
    scene
      .expectExact(synced(stepIndex("Stop after three retries")))
      .resolve(SyncStepUrl, Component.noop);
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
    scene
      .expectExact(synced(stepIndex("Regular TypeScript fetch")))
      .resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Regular TypeScript fetch" })).toExist();
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(synced(stepIndex("Check the response"))).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Check the response" })).toExist();
    scene.expect(Locator.text("So what?")).toHaveCount(0);
    scene.expect(L.role("heading", { name: "Fetch and retry" })).toHaveCount(0);
    scene.expect(L.role("button", { name: "Show complete example" })).toHaveCount(0);
    jumpTo(scene, "Change one caller, not the request");
    scene
      .expectExact(synced(stepIndex("Change one caller, not the request")))
      .resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Change one caller, not the request" })).toExist();
    scene.expect(L.role("button", { name: "Next step" })).toHaveAttribute("disabled", "");
    jumpTo(scene, "Space the retries out");
    scene
      .expectExact(synced(stepIndex("Space the retries out")))
      .resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Space the retries out" })).toExist();
    scene.expect(stepButton("Space the retries out")).toHaveAttribute("aria-current", "step");
    expect(props.frames[stepIndex("Space the retries out")]?.code).toContain(
      "Math.random() * 250 * 2 ** attempt",
    );
  }),
);

it.effect("starts on the step from the URL, clamped to the lesson", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const shared = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      ...props,
      start: stepIndex("Space the retries out"),
    });
    shared.expect(L.role("heading", { name: "Space the retries out" })).toExist();
    const overflow = yield* HtmlScene.make(CodeWalkthroughNoDeps, { ...props, start: 42 });
    overflow.expect(L.role("heading", { name: "Change one caller, not the request" })).toExist();
  }),
);

it.effect("back and forward restore a step without writing history", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    scene.fireCustomEvent(STEP_EVENT, { detail: stepIndex("Stop after three retries") });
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
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      ...props,
      start: stepIndex("Read the inferred type"),
    });
    const get = L.role("button", { name: "get" });
    const tooltip = Locator.attr("id", "walkthrough-type-tooltip");
    scene.expect(tooltip).toHaveAttribute("hidden", "");
    scene.focus(get);
    const getHover = props.frames[stepIndex("Read the inferred type")]?.lines
      .flatMap((line) => line.tokens)
      .find((token) => token.text === "get")?.hover;
    if (!getHover) {
      throw new Error("Missing get hover");
    }
    scene.expect(tooltip).toHaveText(getHover.replaceAll(/\s+/g, " ").trim());
    scene.expect(get).toHaveAttribute("aria-describedby", "walkthrough-type-tooltip");
    scene.click(L.role("button", { name: "tryPromise" }));
    scene.expect(tooltip).toHaveText("tryPromise(…): Effect<Response, NetworkError, never>");
    scene.keydown(L.role("region", { name: "Fetch and retry" }), "Escape");
    scene.expect(tooltip).toHaveAttribute("hidden", "");
    scene.click(L.role("button", { name: "tryPromise" }));
    scene.click(L.role("button", { name: "Next step" }));
    scene
      .expectExact(synced(stepIndex("Start the backoff at 250ms")))
      .resolve(SyncStepUrl, Component.noop);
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
      start: stepIndex("Read the inferred type"),
      typeDismissEvent: `${TYPE_DISMISS_EVENT}:test-player`,
    });
    const tooltip = Locator.attr("id", "walkthrough-type-tooltip");
    scene.click(L.role("button", { name: "get" }));
    scene.click(L.role("button", { name: "tryPromise" }));
    scene.fireCustomEvent(`${TYPE_DISMISS_EVENT}:test-player`, { detail: "stale-key" });
    scene.expect(tooltip).toHaveText("tryPromise(…): Effect<Response, NetworkError, never>");
    const frame = props.frames[stepIndex("Read the inferred type")];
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
    scene
      .expectExact(synced(stepIndex("Regular TypeScript fetch")))
      .resolve(SyncStepUrl, Component.noop);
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
    scene
      .expectExact(synced(stepIndex("Regular TypeScript fetch")))
      .resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Regular TypeScript fetch" })).toExist();
    scene.keydown(region, "ArrowRight", { alt: true });
    scene.expectIgnored();
    scene.expect(L.role("heading", { name: "Regular TypeScript fetch" })).toExist();
    scene.keydown(region, "ArrowLeft");
    scene
      .expectExact(synced(stepIndex("Define the shared failures")))
      .resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Define the shared failures" })).toExist();
  }),
);

it.effect("h and l step like the arrows, unless modified or typing", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Fetch and retry", day01Frames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    const region = L.role("region", { name: "Fetch and retry" });
    scene.keydown(region, "l");
    scene
      .expectExact(synced(stepIndex("Regular TypeScript fetch")))
      .resolve(SyncStepUrl, Component.noop);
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
    scene
      .expectExact(synced(stepIndex("Define the shared failures")))
      .resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Define the shared failures" })).toExist();
  }),
);
