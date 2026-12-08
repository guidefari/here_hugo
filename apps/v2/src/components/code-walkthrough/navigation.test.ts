import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { CodeWalkthroughNoDeps, SyncStepUrl } from "./component";
import { inSection, sectionAt, stepSections } from "./navigation";
import type { Frame } from "./schema";

it("groups consecutive steps by section and keeps unlabelled runs together", () => {
  const sections = stepSections([
    {},
    {},
    { section: "Plain TypeScript" },
    { section: "Plain TypeScript" },
    { section: "Effect" },
    { section: "Plain TypeScript" },
  ]);
  expect(sections).toEqual([
    { label: undefined, start: 0, end: 2 },
    { label: "Plain TypeScript", start: 2, end: 4 },
    { label: "Effect", start: 4, end: 5 },
    { label: "Plain TypeScript", start: 5, end: 6 },
  ]);
  expect(sectionAt(sections, 3)).toEqual({ label: "Plain TypeScript", start: 2, end: 4 });
  expect(sectionAt(sections, 6)).toBeUndefined();
  expect(stepSections([])).toEqual([]);
  expect(inSection("Effect", [{ title: "a" }, { title: "b", section: "Old" }])).toEqual([
    { title: "a", section: "Effect" },
    { title: "b", section: "Effect" },
  ]);
});

function frame(title: string, section?: string): Frame {
  const base: Frame = {
    title,
    filename: "request.ts",
    explanation: title,
    implication: "",
    docs: [],
    code: "",
    lines: [],
    focus: [],
  };
  return section === undefined ? base : { ...base, section };
}

const frames: readonly [Frame, ...Array<Frame>] = [
  frame("Request", "Plain TypeScript"),
  frame("Check", "Plain TypeScript"),
  frame("Retry", "Effect"),
  frame("Delay", "Effect"),
  frame("Return", "Wrap up"),
];

it.effect("lists every step by section in a native popover, marking the current one", () =>
  Effect.gen(function* () {
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      title: "Request walkthrough",
      frames,
      start: 1,
      typeDismissEvent: "request-player",
    });
    const toggle = L.role("button", {
      name: "Step 2 of 5, Plain TypeScript: show all steps",
    });
    const index = L.role("group", { name: "All steps", hidden: true });
    const retry = L.role("button", { name: "Go to step 3: Retry", hidden: true });
    scene.expect(toggle).toHaveAttribute("popovertarget", "request-player-steps");
    scene.expect(Locator.attr("class", "walkthrough-step-position")).toHaveText("2 / 5");
    scene.expect(Locator.attr("class", "walkthrough-section-label")).toHaveText("Plain TypeScript");
    scene.expect(index).toHaveAttribute("id", "request-player-steps");
    scene.expect(index).toHaveAttribute("popover", "auto");
    for (const name of ["Plain TypeScript", "Effect", "Wrap up"]) {
      scene.expect(L.role("list", { name, hidden: true })).toHaveCount(1);
    }
    for (const [position, entry] of frames.entries()) {
      scene
        .expect(
          L.role("button", { name: `Go to step ${position + 1}: ${entry.title}`, hidden: true }),
        )
        .toHaveCount(1);
    }
    const check = L.role("button", { name: "Go to step 2: Check", hidden: true });
    scene.expect(check).toHaveAttribute("aria-current", "step");
    scene.expect(check).toHaveAttribute("autofocus", "");
    scene.expect(retry).toHaveAttribute("popovertargetaction", "hide");
    for (const key of ["ArrowRight", "ArrowLeft", "h", "l", "Escape", "Tab"]) {
      scene.keydown(retry, key);
      scene.expectIgnored();
      scene.expect(L.role("heading", { name: "Check" })).toExist();
    }
    scene.fire(retry, "click", {});
    scene.expectExact(SyncStepUrl.make({ index: 2 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Retry" })).toExist();
    scene.expect(retry).toHaveAttribute("aria-current", "step");
    scene.expect(check).toHaveAttribute("aria-current", false);
    const effectToggle = L.role("button", { name: "Step 3 of 5, Effect: show all steps" });
    scene.expect(effectToggle).toExist();
    scene.keydown(effectToggle, "ArrowLeft");
    scene.expectExact(SyncStepUrl.make({ index: 1 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Check" })).toExist();
  }),
);

it.effect("keeps a fixed step counter and arrows as the reader moves between sections", () =>
  Effect.gen(function* () {
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      title: "Request walkthrough",
      frames,
      start: 1,
    });
    const counter = Locator.attr("class", "walkthrough-step-position");
    scene.expect(counter).toHaveText("2 / 5");
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(SyncStepUrl.make({ index: 2 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(counter).toHaveText("3 / 5");
    scene.expect(Locator.attr("class", "walkthrough-section-label")).toHaveText("Effect");
    scene.click(L.role("button", { name: "Previous step" }));
    scene.expectExact(SyncStepUrl.make({ index: 1 })).resolve(SyncStepUrl, Component.noop);
    scene.keydown(L.role("region", { name: "Request walkthrough" }), "ArrowRight");
    scene.expectExact(SyncStepUrl.make({ index: 2 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Retry" })).toExist();
  }),
);

it.effect("labels the index toggle when a walkthrough has no sections", () =>
  Effect.gen(function* () {
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      title: "Plain walkthrough",
      frames: [frame("One"), frame("Two"), frame("Three")],
    });
    scene.expect(L.role("button", { name: "Step 1 of 3: show all steps" })).toExist();
    scene.expect(Locator.attr("class", "walkthrough-section-label")).toHaveText("All steps");
    scene.expect(L.role("button", { name: "Go to step 3: Three", hidden: true })).toExist();
  }),
);

it.effect("shows a clickable lesson map beside text-only slides in presentation mode", () =>
  Effect.gen(function* () {
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      title: "Request walkthrough",
      frames,
      start: 1,
      presentation: true,
    });
    const map = L.role("navigation", { name: "Lesson map" });
    scene.expect(map).toExist();
    scene.expect(Locator.attr("class", "walkthrough-map-step is-current")).toHaveText("2Check");
    scene.click(L.role("button", { name: "Delay" }));
    scene.expectExact(SyncStepUrl.make({ index: 3 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Delay" })).toExist();
    scene.expect(Locator.attr("class", "walkthrough-map-step is-current")).toHaveText("4Delay");
  }),
);

const series = {
  label: "Effect pilled",
  days: [
    { href: "/day-1/", title: "Day 1 title", current: false },
    { href: "/day-2/", title: "Day 2 title", current: true },
    { href: "/day-3/", title: "Day 3 title", current: false },
  ],
};

it.effect("links the step arrows across series days", () =>
  Effect.gen(function* () {
    const first = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      title: "Request walkthrough",
      frames,
      start: 0,
      series,
    });
    first.expect(L.role("navigation", { name: "Effect pilled" })).toHaveCount(0);
    first
      .expect(L.role("link", { name: "Previous day: Day 1 title" }))
      .toHaveAttribute("href", "/day-1/");
    first.expect(L.role("button", { name: "Next step" })).toExist();

    const last = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      title: "Request walkthrough",
      frames,
      start: frames.length - 1,
      series,
    });
    last
      .expect(L.role("link", { name: "Next day: Day 3 title" }))
      .toHaveAttribute("href", "/day-3/");
    last.expect(L.role("button", { name: "Previous step" })).toExist();
  }),
);
