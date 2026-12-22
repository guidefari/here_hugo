import { expect, it } from "vitest";
import { contrast, toneOf } from "./cover-tone";

const flat = (...colours: ReadonlyArray<readonly [number, number, number]>) =>
  new Uint8ClampedArray(colours.flatMap((colour) => [...colour, 255]));

it.each([
  { name: "a white cover", colour: [255, 255, 255] },
  { name: "a black cover", colour: [0, 0, 0] },
  { name: "a mid grey cover", colour: [118, 118, 118] },
  { name: "a bright red cover", colour: [230, 40, 30] },
  { name: "a mid green cover", colour: [60, 140, 90] },
] as const)("keeps text readable on $name", ({ colour }) => {
  const { ground, ink } = toneOf(flat(colour));
  expect(contrast(ground, ink)).toBeGreaterThanOrEqual(5.4);
});

it("takes a cover’s colour over a slightly larger grey area", () => {
  const grey = [128, 128, 128] as const;
  const blue = [20, 40, 160] as const;
  expect(toneOf(flat(grey, grey, grey, blue, blue)).ground).toEqual(blue);
});
