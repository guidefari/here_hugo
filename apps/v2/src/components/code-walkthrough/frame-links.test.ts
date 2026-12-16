import { expect, it } from "@effect/vitest";
import { compile } from "./compile";
import type { SourceFrame } from "./compile";

const source: SourceFrame = {
  title: "Prose links",
  filename: "base.ts",
  explanation: "Open the playground.",
  implication: "See the docs.",
  lines: [{ id: "base", text: "const base = 1" }],
  focus: ["base"],
};

it("accepts safe playground and external prose links", async () => {
  const links = [
    { text: "playground", href: "/play/?snapshot=day-03/07-pool-unwired&file=simulate.ts&from=6" },
    { text: "docs", href: "https://example.com/docs" },
  ];
  const walkthrough = await compile("Links", [{ ...source, links }]);
  expect(walkthrough.frames[0].links).toEqual(links);
}, 60_000);

it("rejects unsafe local and external prose links", async () => {
  for (const href of [
    "//example.com/play/?snapshot=x",
    "/other/?snapshot=x",
    "http://example.com",
  ]) {
    await expect(
      compile("Invalid link", [{ ...source, links: [{ text: "playground", href }] }]),
    ).rejects.toThrow("Invalid external link");
  }
}, 60_000);
