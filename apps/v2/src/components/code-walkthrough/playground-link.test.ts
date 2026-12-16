import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { CodeWalkthroughNoDeps } from "./component";
import { compile } from "./compile";
import type { SourceFrame } from "./compile";

const frame: SourceFrame = {
  title: "Build a pool",
  filename: "plain/typescript.ts",
  explanation: "Workers share one iterator.",
  implication: "",
  lines: [{ id: "one", text: "const pool = [];" }],
  focus: [],
};

it.effect("links a code step to its snapshot in the playground, in a new tab", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() =>
      compile("Snapshot", [{ ...frame, snapshot: "day-03/04-worker-pool" }]),
    );
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    const link = L.role("link", { name: "Run this code in the playground (opens in a new tab)" });
    scene.expect(link).toHaveAttribute("href", "/play/?snapshot=day-03/04-worker-pool&from=1");
    scene.expect(link).toHaveAttribute("target", "_blank");
  }),
);

it.effect("returns to the active step when paired examples share a title", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() =>
      compile("Cleanup", [
        { ...frame, snapshot: "day-03/14-typescript-cleanup" },
        { ...frame, snapshot: "day-03/13-effect-cleanup" },
      ]),
    );
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, { ...props, start: 1 });
    scene
      .expect(L.role("link", { name: "Run this code in the playground (opens in a new tab)" }))
      .toHaveAttribute("href", "/play/?snapshot=day-03/13-effect-cleanup&from=2");
  }),
);

it.effect("leaves steps without a snapshot unchanged", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("Plain", [frame]));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    scene
      .expect(L.role("link", { name: "Run this code in the playground (opens in a new tab)" }))
      .toHaveCount(0);
  }),
);

it("rejects snapshots that do not exist", async () => {
  await expect(
    compile("Missing", [{ ...frame, snapshot: "day-03/does-not-exist" }]),
  ).rejects.toThrow("Unknown snapshot day-03/does-not-exist");
});
