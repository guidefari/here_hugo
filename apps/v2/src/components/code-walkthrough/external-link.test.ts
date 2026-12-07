import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { CodeWalkthroughNoDeps } from "./component";
import { compile } from "./compile";
import type { SourceFrame } from "./compile";
import { externalLinkAttrs } from "./external-link";

const frame: SourceFrame = {
  title: "Keep exploring",
  filename: "",
  explanation: "Read the original post or go back to the previous day.",
  implication: "",
  lines: [],
  focus: [],
};

it("opens only absolute web URLs in a new tab", () => {
  expect(externalLinkAttrs("https://effect.website/")).toEqual({
    target: "_blank",
    rel: "noopener noreferrer",
  });
  for (const href of ["/effect-pilled-day-2-cancellation/", "?step=2", "#top"]) {
    expect(externalLinkAttrs(href)).toEqual({ target: undefined, rel: undefined });
  }
});

it.effect(
  "opens external prose and resource links in a new tab but keeps site links in place",
  () =>
    Effect.gen(function* () {
      const props = yield* Effect.promise(() =>
        compile("Links", [
          {
            ...frame,
            links: [{ text: "original post", href: "https://example.com/original" }],
            docs: [
              { label: "Runnable example", href: "https://github.com/example/examples" },
              { label: "Day 2", href: "/effect-pilled-day-2-cancellation/" },
            ],
          },
        ]),
      );
      const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
      for (const name of ["original post", "Runnable example"]) {
        scene.expect(L.role("link", { name })).toHaveAttribute("target", "_blank");
        scene.expect(L.role("link", { name })).toHaveAttribute("rel", "noopener noreferrer");
      }
      scene.expect(Locator.attr("target", "_blank")).toHaveCount(2);
    }),
);
