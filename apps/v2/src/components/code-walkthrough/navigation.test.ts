import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { CodeWalkthroughNoDeps, SyncStepUrl } from "./component";
import { navigationGroups, sectionIndex } from "./navigation";
import type { Frame } from "./schema";

const stages = [
  { title: "Request", group: "fetch" },
  { title: "Check", group: "fetch" },
  { title: "Retry", group: "retry" },
  { title: "Delay", group: "retry" },
  { title: "Return", group: "fetch" },
  { title: "Finish" },
];

it("keeps repeated noncontiguous keys separate and falls back to the title", () => {
  expect(navigationGroups(stages)).toEqual([
    { key: "fetch", label: "Request", start: 0, end: 2 },
    { key: "retry", label: "Retry", start: 2, end: 4 },
    { key: "fetch", label: "Return", start: 4, end: 5 },
    { key: "Finish", label: "Finish", start: 5, end: 6 },
  ]);
  expect(navigationGroups([])).toEqual([]);
  expect(navigationGroups([{ title: "Same" }, { title: "Same" }])).toEqual([
    { key: "Same", label: "Same", start: 0, end: 2 },
  ]);
});

it("accepts only integer section starts within the available groups", () => {
  const groups = navigationGroups(stages);
  for (const index of [0, 2, 4, 5]) {
    expect(sectionIndex(String(index), groups)).toBe(index);
  }
  for (const value of ["", " ", "-1", "1", "3", "6", "2.5", "2x", "2e0", "Infinity"]) {
    expect(sectionIndex(value, groups)).toBeUndefined();
  }
  expect(sectionIndex("9007199254740992", groups)).toBeUndefined();
  expect(sectionIndex("0", [])).toBeUndefined();
});

function frame(title: string, group: string): Frame {
  return {
    title,
    group,
    filename: "request.ts",
    explanation: title,
    implication: "",
    docs: [],
    code: "",
    lines: [],
    focus: [],
  };
}

it.effect("selects native sections and renders only their local accessible marks", () =>
  Effect.gen(function* () {
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      title: "Request walkthrough",
      frames: [
        frame("Request", "fetch"),
        frame("Check", "fetch"),
        frame("Retry", "retry"),
        frame("Delay", "retry"),
        frame("Return", "fetch"),
      ],
      start: 1,
    });
    const section = L.role("combobox", { name: "Walkthrough section" });
    scene.expect(section).toHaveValue("0");
    scene.expect(L.role("option", { name: "Request" })).toHaveAttribute("value", "0");
    scene.expect(L.role("option", { name: "Retry" })).toHaveAttribute("value", "2");
    scene.expect(L.role("option", { name: "Return" })).toHaveAttribute("value", "4");
    scene.keydown(section, "ArrowRight");
    scene.expectIgnored();
    scene.expect(section).toHaveValue("0");
    scene
      .expect(L.role("button", { name: "Step 2: Check" }))
      .toHaveAttribute("aria-current", "step");
    scene.expect(L.role("button", { name: "Step 3: Retry" })).toHaveCount(0);
    scene.expect(Locator.attr("class", "walkthrough-dots")).toHaveText("");
    scene.change(section, "2");
    scene.expectExact(SyncStepUrl.make({ index: 2 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(section).toHaveValue("2");
    scene.expect(L.role("heading", { name: "Retry" })).toExist();
    scene.expect(L.role("button", { name: "Step 1: Request" })).toHaveCount(0);
    scene
      .expect(L.role("button", { name: "Step 3: Retry" }))
      .toHaveAttribute("aria-current", "step");
    scene.click(L.role("button", { name: "Step 4: Delay" }));
    scene.expectExact(SyncStepUrl.make({ index: 3 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(section).toHaveValue("2");
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(SyncStepUrl.make({ index: 4 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(section).toHaveValue("4");
    scene
      .expect(L.role("button", { name: "Step 5: Return" }))
      .toHaveAttribute("aria-current", "step");
    scene.expect(L.role("button", { name: "Step 1: Request" })).toHaveCount(0);
    for (const value of ["1", "-1", "5", "2x", ""]) {
      scene.change(section, value);
      scene.expectIgnored();
      scene.expect(section).toHaveValue("4");
    }
  }),
);
