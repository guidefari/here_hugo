import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { CodeWalkthroughNoDeps, SyncStepUrl } from "./component";
import { compile } from "./compile";
import { day01Frames, day01HoverSymbols } from "./day-01";

it.effect("marks the change from manual plumbing to Effect before introducing its code", () =>
  Effect.gen(function* () {
    const start = day01Frames.findIndex(
      (frame) => frame.title === "Record attempts and scheduled retries",
    );
    expect(start).toBeGreaterThanOrEqual(0);
    const props = yield* Effect.promise(() => compile("Day 1", day01Frames, day01HoverSymbols));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, {
      ...props,
      start,
      presentation: true,
    });
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(SyncStepUrl.make({ index: start + 1 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Now, the Effect way" })).toExist();
    scene.expect(Locator.text("Let's replace it with a saner implementation.")).toExist();
    scene.expect(Locator.text("We'll rebuild the same request one piece at a time.")).toExist();
    scene.expect(L.role("button", { name: "Copy code" })).toHaveCount(0);
    scene.click(L.role("button", { name: "Next step" }));
    scene.expectExact(SyncStepUrl.make({ index: start + 2 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Use fetch inside Effect" })).toExist();
    scene.expect(L.role("region", { name: "effect/fetch.ts code" })).toExist();
    scene.click(L.role("button", { name: "Previous step" }));
    scene.expectExact(SyncStepUrl.make({ index: start + 1 })).resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Now, the Effect way" })).toExist();
  }),
);
