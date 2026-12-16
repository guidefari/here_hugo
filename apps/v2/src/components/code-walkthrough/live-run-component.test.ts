import { it } from "@effect/vitest";
import { Effect } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { CodeWalkthroughNoDeps, SyncStepUrl } from "./component";
import { compile } from "./compile";
import { day02Frames, day02HoverSymbols, day02SharedFiles } from "./day-02";

const stepIndex = (title: string) => day02Frames.findIndex((frame) => frame.title === title);

it.effect("waits for Play on live steps and hides their conclusion until a run settles", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() =>
      compile("Day 2", day02Frames, day02HoverSymbols, day02SharedFiles),
    );
    const before = stepIndex("Swap the jittered wait for a fixed 3s sleep");
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      ...props,
      start: before,
      presentation: true,
    });
    scene.expect(L.role("button", { name: "Run again" })).toHaveAttribute("disabled", "");
    scene.expect(L.role("button", { name: "Play" })).toHaveAttribute("disabled", "");
    scene.expect(L.role("group", { name: "Live run" })).toHaveCount(0);
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(SyncStepUrl.make({ index: before + 1 })).resolve(SyncStepUrl, Component.noop);
    scene
      .expect(L.role("heading", { name: "Scenario: user leaves during the 3s sleep" }))
      .toExist();
    scene.expect(L.role("button", { name: "Run again" })).toHaveAttribute("disabled", "");
    scene.expect(Locator.attr("data-lane", "request")).toExist();
    scene.expect(Locator.attr("data-lane", "wait")).toExist();
    scene.click(L.role("button", { name: "Play" }));
    scene.expect(L.role("button", { name: "Run again" })).toHaveAttribute("disabled", "");
    scene.expect(L.role("button", { name: "Play" })).toHaveAttribute("disabled", "");
    scene
      .expect(Locator.attr("class", "walkthrough-implication walkthrough-outcome"))
      .toHaveCount(0);
    scene.expect(Locator.attr("class", "walkthrough-implication")).toHaveCount(0);
    scene.expect(L.role("button", { name: "Run request" })).toHaveCount(0);
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(SyncStepUrl.make({ index: before + 2 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("group", { name: "Live run" })).toHaveCount(0);
  }),
);
