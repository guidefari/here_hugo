import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { CodeWalkthroughNoDeps, SyncStepUrl } from "./component";
import { compile } from "./compile";
import { day01PostFrames } from "./day-01-post";
import { day01Frames } from "./day-01";
import { day02Frames } from "./day-02";
import { stepSections } from "./navigation";

const stepIndex = (title: string) => {
  const index = day01PostFrames.findIndex((frame) => frame.title === title);
  if (index < 0) {
    throw new Error(`Missing post step: ${title}`);
  }
  return index;
};
const jumpTo = (scene: HtmlScene.Steps<typeof CodeWalkthroughNoDeps>, title: string) =>
  scene.fire(
    L.role("button", { name: `Go to step ${stepIndex(title) + 1}: ${title}`, hidden: true }),
    "click",
    {},
  );

it.effect("presents the whole post with real text-only steps and no focus-mode gate", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Day 1", day01PostFrames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, { ...props, presentation: true });
    scene.expect(L.role("heading", { name: "TypeScript's missing standard library" })).toExist();
    scene.expect(Locator.attr("class", "walkthrough-step-count")).toHaveCount(0);
    scene.expect(Locator.text(`01 / ${props.frames.length}`)).toHaveCount(0);
    scene.expect(L.role("button", { name: "Copy code" })).toHaveCount(0);
    scene.expect(L.role("button", { name: "Focus view" })).toHaveCount(0);
    scene.click(L.role("button", { name: "Next step" }));
    scene
      .expectExact(SyncStepUrl.make({ index: stepIndex("Retrying a GET") }))
      .resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("heading", { name: "Retrying a GET" })).toExist();
    scene.expect(L.role("button", { name: "Copy code" })).toHaveCount(0);
    scene.click(L.role("button", { name: "Next step" }));
    scene
      .expectExact(SyncStepUrl.make({ index: stepIndex("Define the shared failures") }))
      .resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("region", { name: "shared/errors.ts code" })).toExist();
    scene.expect(L.role("button", { name: "Copy code" })).toExist();
    jumpTo(scene, "Record attempts and scheduled retries");
    scene
      .expectExact(SyncStepUrl.make({ index: stepIndex("Record attempts and scheduled retries") }))
      .resolve(SyncStepUrl, Component.noop);
    scene
      .expect(
        Locator.text(
          "the point I'm trying to make is, a pretty basic thing, a light version of a production hardened fetch can get ugly very quickly",
        ),
      )
      .toExist();
    jumpTo(scene, "Less project-specific plumbing");
    scene
      .expectExact(SyncStepUrl.make({ index: stepIndex("Less project-specific plumbing") }))
      .resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("button", { name: "Copy code" })).toHaveCount(0);
    scene.expect(L.role("link", { name: "Effect.retry" })).toExist();
    scene.expect(L.role("link", { name: "Schedule" })).toExist();
    for (const { name, title } of [
      { name: "retry loop", title: "Compose them at the call site" },
      { name: "scheduling API", title: "Start the backoff at 250ms" },
      { name: "span lifecycle", title: "Trace the whole retried operation" },
    ]) {
      scene
        .expect(L.role("link", { name }))
        .toHaveAttribute("href", `?step=${stepIndex(title) + 1}`);
    }
    jumpTo(scene, "Discipline doesn't scale");
    scene
      .expectExact(SyncStepUrl.make({ index: stepIndex("Discipline doesn't scale") }))
      .resolve(SyncStepUrl, Component.noop);
    scene.expect(L.role("button", { name: "Copy code" })).toHaveCount(0);
    scene
      .expect(L.role("link", { name: "Watch from 7:13" }))
      .toHaveAttribute("href", "https://youtu.be/rPKohHGPqCY?t=433");
    scene.expect(L.role("link", { name: "Run both versions" })).toExist();
    for (const icon of ["effect.svg", "youtube.ico", "github.svg"]) {
      scene.expect(Locator.attr("src", `/walkthrough/${icon}`)).toHaveAttribute("alt", "");
    }
    expect(props.frames).toHaveLength(day01Frames.length + 5);
  }),
);

it("labels every step of the Day 1 post and Day 2 with a section", () => {
  for (const frames of [day01PostFrames, day02Frames]) {
    expect(frames.every((frame) => frame.section !== undefined)).toBe(true);
  }
  expect(stepSections(day01PostFrames).map(({ label }) => label)).toEqual([
    "The problem",
    "Plain TypeScript",
    "Effect",
    "Wrap up",
  ]);
  expect(stepSections(day02Frames).map(({ label }) => label)).toEqual([
    "The problem",
    "Plain TypeScript",
    "Effect",
    "Other times to cancel",
    "Wrap up",
  ]);
});
