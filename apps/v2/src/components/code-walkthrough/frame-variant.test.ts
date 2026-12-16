import { expect, it } from "@effect/vitest";
import { compile } from "./compile";
import type { SourceFrame } from "./compile";
import { activeFrame } from "./frame-variant";

const playground = "/play/?snapshot=day-03/07-pool-unwired&file=simulate.ts&from=6";

const source: SourceFrame = {
  title: "Compare",
  filename: "base.ts",
  explanation: "The base value.",
  implication: "See the base docs.",
  prose: [{ id: "base-prose", text: "The base value." }],
  links: [{ text: "base docs", href: "https://example.com/docs" }],
  references: [{ text: "base value", line: "base", symbol: "base" }],
  lines: [{ id: "base", text: "const base = 1" }],
  focus: ["base"],
  variant: {
    primaryLabel: "Base",
    label: "Alternative",
    title: "Alternative title",
    filename: "variant.ts",
    explanation: "The alternative value.",
    implication: "Open the playground.",
    links: [{ text: "playground", href: playground }],
    references: [
      { text: "alternative value", line: "alternative", symbol: "alternative", note: "Variant" },
    ],
    lines: [{ id: "alternative", text: "const alternative = 2" }],
    focus: ["alternative"],
  },
};

it("compiles and switches variant prose and real hover targets without changing the base", async () => {
  const walkthrough = await compile("Variants", [source]);
  const frame = walkthrough.frames[0];
  const variant = frame.variant;
  expect(variant).toBeDefined();
  const selected = activeFrame(frame, true);
  expect(selected).toMatchObject({
    title: "Alternative title",
    explanation: "The alternative value.",
    implication: "Open the playground.",
    links: [{ text: "playground", href: playground }],
  });
  const reference = selected.references?.[0];
  expect(selected.prose).toBeUndefined();
  expect(reference).toMatchObject({ text: "alternative value", note: "Variant" });
  const line = selected.lines.find((entry) => reference?.key.startsWith(`${entry.id}:`));
  const tokenIndex = Number(reference?.key.slice((line?.id.length ?? 0) + 1));
  expect(line?.tokens[tokenIndex]).toMatchObject({ text: "alternative", hover: "alternative: 2" });
  expect(activeFrame(frame, false)).toBe(frame);
  expect(frame.explanation).toBe("The base value.");
  expect(frame.title).toBe("Compare");
  expect(frame.prose).toEqual(source.prose);
  expect(frame.links).toEqual([{ text: "base docs", href: "https://example.com/docs" }]);
  expect(frame.references?.[0]?.text).toBe("base value");
}, 60_000);

it("preserves legacy fallback and honors explicitly empty overrides", async () => {
  const variant = source.variant;
  if (variant === undefined) {
    throw new Error("Missing fixture variant");
  }
  const {
    title: _title,
    explanation: _explanation,
    implication: _implication,
    links: _links,
    references: _references,
    ...legacy
  } = variant;
  const walkthrough = await compile("Fallback", [
    { ...source, variant: legacy },
    {
      ...source,
      title: "Empty overrides",
      variant: { ...legacy, explanation: "", implication: "", links: [], references: [] },
    },
  ]);
  const frame = walkthrough.frames[0];
  const empty = walkthrough.frames[1];
  if (empty === undefined) {
    throw new Error("Missing empty override frame");
  }
  expect(frame.variant).not.toHaveProperty("explanation");
  expect(frame.variant).not.toHaveProperty("links");
  expect(frame.variant).not.toHaveProperty("references");
  expect(activeFrame(frame, true)).toMatchObject({
    title: "Compare",
    explanation: source.explanation,
    implication: source.implication,
    links: frame.links,
    references: [],
    prose: source.prose,
  });
  expect(activeFrame(empty, true)).toMatchObject({
    explanation: "",
    implication: "",
    links: [],
    references: [],
  });
}, 60_000);

it("rejects unsafe local and external prose links", async () => {
  const variant = source.variant;
  if (variant === undefined) {
    throw new Error("Missing fixture variant");
  }
  for (const href of [
    "//example.com/play/?snapshot=x",
    "/other/?snapshot=x",
    "http://example.com",
  ]) {
    await expect(
      compile("Invalid link", [
        { ...source, variant: { ...variant, links: [{ text: "playground", href }] } },
      ]),
    ).rejects.toThrow("Invalid external link");
  }
}, 60_000);

it("validates variant references against variant prose and code", async () => {
  const variant = source.variant;
  if (variant === undefined) {
    throw new Error("Missing fixture variant");
  }
  await expect(
    compile("Invalid reference", [
      {
        ...source,
        variant: {
          ...variant,
          references: [{ text: "alternative value", line: "missing", symbol: "alternative" }],
        },
      },
    ]),
  ).rejects.toThrow("Missing prose reference line missing");
}, 60_000);
