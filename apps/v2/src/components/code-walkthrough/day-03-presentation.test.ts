import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { CodeWalkthroughNoDeps } from "./component";
import { compile } from "./compile";
import { day03Frames, day03HoverSymbols, day03SharedFiles } from "./day-03";

for (const example of [
  { title: "Write the worker pool", technology: "TypeScript", icon: "typescript.svg", links: [] },
  {
    title: "Use the concurrency option",
    technology: "Effect",
    icon: "effect.svg",
    links: [{ text: "Effect.forEach", anchor: "forEach" }],
  },
  {
    title: "Cancel the whole import",
    technology: "Effect",
    icon: "effect.svg",
    links: [
      { text: "Effect.forEach", anchor: "forEach" },
      { text: "Fiber.interrupt(importFiber)", anchor: "interrupt" },
    ],
  },
]) {
  it.effect(`${example.title}: renders its technology icon and inline API links`, () =>
    Effect.gen(function* () {
      const frame = day03Frames.find(({ title }) => title === example.title);
      if (!frame) {
        return yield* Effect.die(new Error("Missing comparison frame"));
      }
      const props = yield* Effect.promise(() =>
        compile("Day 3", [frame], day03HoverSymbols, day03SharedFiles),
      );
      const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
      scene
        .expect(L.role("heading", { name: `${example.technology} ${example.title}` }))
        .toHaveCount(1);
      scene
        .expect(L.role("img", { name: example.technology }))
        .toHaveAttribute("src", `/walkthrough/${example.icon}`);
      expect(props.frames[0].title).not.toMatch(/^(TypeScript|Effect):/);
      for (const link of example.links) {
        const target = L.role("link", { name: link.text });
        scene
          .expect(target)
          .toHaveAttribute(
            "href",
            `https://effect.website/docs/v4/api/effect/${link.text.startsWith("Fiber.") ? "Fiber" : "Effect"}/#${link.anchor}`,
          );
        scene.expect(target).toHaveAttribute("target", "_blank");
        scene.expect(target).toHaveAttribute("rel", "noopener noreferrer");
      }
    }),
  );
}
