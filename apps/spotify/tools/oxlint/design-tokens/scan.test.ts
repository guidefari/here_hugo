import { expect, it } from "vitest";
import { declarationsOf, kindOf, scanStylesheet } from "./scan.ts";

it("flags raw radius, spacing, font size and colour values", () => {
  const findings = scanStylesheet(`.a {
  padding: 10px var(--space-2);
  margin: 0 calc(-1 * var(--space-1));
  border-radius: 0 0 var(--radius-row) var(--radius-row);
  border-top-left-radius: 7px;
  font: 800 1.5rem / 1 var(--display);
  font-size: var(--t-small);
  color: #fff;
  mask-image: linear-gradient(#000, transparent);
  width: 52px;
}`);
  expect(findings.map(({ line, kind }) => `${line} ${kind}`)).toEqual([
    "2 spacing",
    "5 radius",
    "6 font size",
    "8 colour",
  ]);
});

it("reads custom properties with digits and ignores selectors and media queries", () => {
  const declarations = declarationsOf(`@media (max-width: 650px) {
  a:hover { --divider-1-ink: #000; }
}`);
  expect(declarations.map((d) => d.property)).toEqual(["--divider-1-ink"]);
  expect(kindOf("--divider-1-ink", "#000")).toBeNull();
});
