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
    scene.expect(Locator.attr("class", "walkthrough-step-position")).toHaveText("Step 2 of 5");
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
    for (const target of [toggle, retry]) {
      for (const key of ["ArrowRight", "ArrowLeft", "h", "l", "Escape", "Tab"]) {
        scene.keydown(target, key);
        scene.expectIgnored();
        scene.expect(L.role("heading", { name: "Check" })).toExist();
      }
    }
    scene.fire(retry, "click", {});
    scene.expectExact(SyncStepUrl.make({ index: 2 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Retry" })).toExist();
    scene.expect(retry).toHaveAttribute("aria-current", "step");
    scene.expect(check).toHaveAttribute("aria-current", false);
    scene.expect(L.role("button", { name: "Step 3 of 5, Effect: show all steps" })).toExist();
  }),
);

it.effect("shows one dot per step in the current section and moves with the reader", () =>
  Effect.gen(function* () {
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      title: "Request walkthrough",
      frames,
      start: 1,
    });
    scene.expect(L.role("button", { name: "Step 1: Request" })).toExist();
    scene
      .expect(L.role("button", { name: "Step 2: Check" }))
      .toHaveAttribute("aria-current", "step");
    scene.expect(L.role("button", { name: "Step 3: Retry" })).toHaveCount(0);
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(SyncStepUrl.make({ index: 2 })).resolve(SyncStepUrl, Component.noop);
    scene
      .expect(L.role("button", { name: "Step 3: Retry" }))
      .toHaveAttribute("aria-current", "step");
    scene.expect(L.role("button", { name: "Step 1: Request" })).toHaveCount(0);
    scene.click(L.role("button", { name: "Step 4: Delay" }));
    scene.expectExact(SyncStepUrl.make({ index: 3 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Delay" })).toExist();
    scene.click(L.role("button", { name: "Previous step" }));
    scene.expectExact(SyncStepUrl.make({ index: 2 })).resolve(SyncStepUrl, Component.noop);
    scene.keydown(L.role("region", { name: "Request walkthrough" }), "ArrowRight");
    scene.expectExact(SyncStepUrl.make({ index: 3 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Delay" })).toExist();
  }),
);

it.effect("keeps every dot when a walkthrough has no sections", () =>
  Effect.gen(function* () {
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      title: "Plain walkthrough",
      frames: [frame("One"), frame("Two"), frame("Three")],
    });
    scene.expect(L.role("button", { name: "Step 1 of 3: show all steps" })).toExist();
    for (const name of ["Step 1: One", "Step 2: Two", "Step 3: Three"]) {
      scene.expect(L.role("button", { name })).toExist();
    }
    scene.expect(L.role("button", { name: "Go to step 3: Three", hidden: true })).toExist();
  }),
);
