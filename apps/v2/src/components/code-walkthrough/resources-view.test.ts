import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { CodeWalkthroughNoDeps } from "./component";
import { compile } from "./compile";
import type { SourceFrame } from "./compile";

const source: SourceFrame = {
  title: "Keep exploring",
  filename: "",
  explanation: "Read, watch, or run the examples.",
  implication: "",
  lines: [],
  focus: [],
};

const resources = [
  {
    label: "Dillon on the Effect podcast",
    href: "https://effect.website/podcast/",
    icon: "/walkthrough/effect.svg",
    description: "Full episode · Effect website",
  },
  {
    label: "Watch from 7:13",
    href: "https://www.youtube.com/watch?v=example&t=433",
    icon: "/walkthrough/youtube.ico",
    description: "YouTube · starts at 7:13",
  },
  {
    label: "Run both versions",
    href: "https://github.com/example/examples",
    icon: "/walkthrough/github.svg",
    description: "GitHub · runnable TypeScript examples",
  },
];

it.effect(
  "preserves compiled resource metadata and renders decorative icons with named links",
  () =>
    Effect.gen(function* () {
      const props = yield* Effect.promise(() =>
        compile("Resources", [{ ...source, docs: resources }]),
      );
      expect(props.frames[0].docs).toEqual(resources);
      const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
      scene.expect(L.role("navigation", { name: "Further reading" })).toHaveCount(1);
      scene.expect(Locator.attr("class", "walkthrough-resource")).toHaveCount(3);
      for (const resource of resources) {
        const link = L.role("link", { name: resource.label });
        scene.expect(link).toHaveAttribute("href", resource.href);
        scene.expect(link).toHaveAttribute("aria-label", resource.label);
        scene.expect(Locator.text(resource.description)).toHaveCount(1);
        const icon = Locator.attr("src", resource.icon);
        scene.expect(icon).toHaveAttribute("alt", "");
        scene.expect(icon).toHaveAttribute("width", "24");
        scene.expect(icon).toHaveAttribute("height", "24");
      }
      scene.expect(Locator.attr("class", "walkthrough-resource-arrow")).toHaveCount(3);
      scene
        .expect(
          Locator.and(
            Locator.attr("class", "walkthrough-resource-arrow"),
            Locator.attr("aria-hidden", "true"),
          ),
        )
        .toHaveCount(3);
      scene.expect(Locator.attr("target", "_blank")).toHaveCount(0);
      scene.expect(Locator.attr("rel", "noopener noreferrer")).toHaveCount(0);
    }),
);

it.effect("keeps API documentation links plain when no metadata is authored", () =>
  Effect.gen(function* () {
    const docs = [
      { label: "Effect.retry", href: "https://effect.website/docs/error-management/retrying/" },
    ];
    const props = yield* Effect.promise(() => compile("API docs", [{ ...source, docs }]));
    expect(props.frames[0].docs).toEqual(docs);
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    scene.expect(Locator.attr("class", "walkthrough-docs")).toHaveCount(1);
    scene
      .expect(L.role("link", { name: "Effect.retry" }))
      .toHaveAttribute("href", "https://effect.website/docs/error-management/retrying/");
    scene.expect(Locator.attr("class", "walkthrough-resource")).toHaveCount(0);
    scene.expect(Locator.attr("class", "walkthrough-resource-icon")).toHaveCount(0);
    scene.expect(Locator.attr("class", "walkthrough-resource-description")).toHaveCount(0);
    scene.expect(Locator.attr("class", "walkthrough-resource-arrow")).toHaveCount(0);
  }),
);

it.effect("renders partial metadata without inventing icons or descriptions", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() =>
      compile("Partial resources", [
        {
          ...source,
          docs: [
            {
              label: "Read the docs",
              href: "https://effect.website",
              description: "Effect website",
            },
            {
              label: "Examples",
              href: "https://github.com/example",
              icon: "/walkthrough/github.svg",
            },
            { label: "API", href: "https://effect.website/docs" },
          ],
        },
      ]),
    );
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    scene.expect(Locator.attr("class", "walkthrough-resource")).toHaveCount(3);
    scene.expect(Locator.attr("class", "walkthrough-resource-icon")).toHaveCount(1);
    scene.expect(Locator.attr("class", "walkthrough-resource-description")).toHaveCount(1);
    scene
      .expect(L.role("link", { name: "API" }))
      .toHaveAttribute("href", "https://effect.website/docs");
  }),
);

it.effect("omits the resource navigation when no links are authored", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() => compile("No resources", [source]));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    scene.expect(L.role("navigation", { name: "Further reading" })).toHaveCount(0);
  }),
);
