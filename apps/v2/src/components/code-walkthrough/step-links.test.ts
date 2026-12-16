import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { CodeWalkthroughNoDeps } from "./component";
import { compile } from "./compile";
import type { SourceFrame } from "./compile";

const earlier: SourceFrame = {
  title: "Build the retry loop",
  filename: "",
  explanation: "Retry one request.",
  implication: "",
  lines: [],
  focus: [],
};
const conclusion: SourceFrame = {
  ...earlier,
  title: "Conclusion",
  explanation: "Revisit the retry loop.",
  links: [{ text: "retry loop", target: earlier.title }],
};

it.effect("renders prose links using the target's position in the compiled walkthrough", () =>
  Effect.gen(function* () {
    const frames = [{ ...earlier, title: "Introduction" }, earlier, conclusion];
    const props = yield* Effect.promise(() => compile("Backlinks", frames));
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, { ...props, start: 2 });
    scene.expect(L.role("link", { name: "retry loop" })).toHaveAttribute("href", "?step=2");
    expect(props.frames[2]?.links).toEqual([{ text: "retry loop", href: "?step=2" }]);
  }),
);

it("links to the requested implementation when paired slides share a title", async () => {
  const result = await compile("Paired examples", [
    { ...earlier, technology: "typescript" },
    { ...earlier, technology: "effect" },
    { ...conclusion, links: [{ text: "retry loop", target: earlier.title, technology: "effect" }] },
  ]);
  expect(result.frames.at(-1)?.links).toEqual([{ text: "retry loop", href: "?step=2" }]);
});

it("rejects absent or ambiguous targets and links missing from the prose", async () => {
  await expect(compile("Missing target", [conclusion])).rejects.toThrow("Invalid step link");
  await expect(compile("Ambiguous target", [earlier, earlier, conclusion])).rejects.toThrow(
    "Invalid step link",
  );
  await expect(
    compile("Missing text", [
      earlier,
      { ...conclusion, links: [{ text: "other words", target: earlier.title }] },
    ]),
  ).rejects.toThrow("Invalid step link");
});

it.effect("renders external prose links without converting them to step links", () =>
  Effect.gen(function* () {
    const props = yield* Effect.promise(() =>
      compile("Attribution", [
        {
          ...conclusion,
          links: [{ text: "retry loop", href: "https://example.com/original" }],
        },
      ]),
    );
    const scene = yield* HtmlScene.make(CodeWalkthroughNoDeps, props);
    scene
      .expect(L.role("link", { name: "retry loop" }))
      .toHaveAttribute("href", "https://example.com/original");
  }),
);

it("rejects unsafe external URLs and external links missing from the prose", async () => {
  for (const href of ["javascript:alert(1)", "http://example.com", "/relative", "not a URL"]) {
    await expect(
      compile("Unsafe attribution", [{ ...conclusion, links: [{ text: "retry loop", href }] }]),
    ).rejects.toThrow("Invalid external link");
  }
  await expect(
    compile("Missing attribution text", [
      { ...conclusion, links: [{ text: "absent words", href: "https://example.com" }] },
    ]),
  ).rejects.toThrow("Invalid external link");
});
