import { expect, it } from "@effect/vitest";
import { readStep, withStep } from "./url-state";

const page = "https://guidefari.com/effect-pilled-day-1-typed-errors";

it("reads a one-based step and clamps anything out of range or malformed", () => {
  expect(readStep(page, 8)).toBe(0);
  expect(readStep(`${page}?step=4`, 8)).toBe(3);
  expect(readStep(`${page}?step=99`, 8)).toBe(7);
  expect(readStep(`${page}?step=0`, 8)).toBe(0);
  expect(readStep(`${page}?step=-2`, 8)).toBe(0);
  expect(readStep(`${page}?step=2.5`, 8)).toBe(0);
  expect(readStep(`${page}?step=abc`, 8)).toBe(0);
});

it("writes the step while keeping other query parameters and the hash", () => {
  expect(withStep(`${page}?ref=feed#walkthrough`, 3)).toBe(`${page}?ref=feed&step=4#walkthrough`);
  expect(withStep(`${page}?ref=feed&step=4#walkthrough`, 0)).toBe(`${page}?ref=feed#walkthrough`);
  expect(withStep(`${page}?step=2`, 6)).toBe(`${page}?step=7`);
});
