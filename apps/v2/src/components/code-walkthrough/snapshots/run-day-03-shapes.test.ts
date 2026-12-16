import { describe, expect, it } from "vitest";
import { snapshots } from "./index";
import { snapshotRunner } from "./run-snapshot";

const output = snapshotRunner();

const numbers = (lines: ReadonlyArray<string>, pattern: RegExp) =>
  lines.flatMap((line) => {
    const value = pattern.exec(line)?.[1];
    return value === undefined ? [] : [Number(value)];
  });
const indexOf = (lines: ReadonlyArray<string>, text: string) =>
  lines.findIndex((line) => line.includes(text));
const timeOf = (lines: ReadonlyArray<string>, text: string) =>
  Number(
    /^\[(\d+\.\d{2})s\]/.exec(lines[indexOf(lines, text)] ?? "")?.[1] ??
      Number.NaN,
  );

const shapes = [
  "day-03/20-stream-rows",
  "day-03/21-named-loads",
  "day-03/22-weighted-imports",
];

describe("running the other Day 3 shapes under Node", () => {
  it("has a snapshot for each shape", () => {
    expect(
      snapshots.filter(({ id }) => shapes.includes(id)).map(({ id }) => id),
    ).toEqual(shapes);
  });

  it.concurrent.each(shapes)(
    "%s prints timestamped lines",
    async (id) => {
      const lines = await output(id);
      expect(lines.every((line) => /^\[\d+\.\d{2}s\] /.test(line))).toBe(true);
    },
    15_000,
  );

  it.concurrent("the stream imports three rows at a time and reads at most three rows ahead", async () => {
    const lines = await output("day-03/20-stream-rows");
    expect(Math.max(...numbers(lines, /\((\d+) importing\)/))).toBe(3);
    expect(
      Math.max(...numbers(lines, /\((\d+) read but not imported yet\)/)),
    ).toBeLessThanOrEqual(3);
    expect(indexOf(lines, "read row 4")).toBeGreaterThan(
      indexOf(lines, "row 1 imported"),
    );
    expect(lines.filter((line) => /row \d+ imported$/.test(line)).length).toBe(
      12,
    );
    expect(lines.at(-1)).toContain("import finished");
  }, 15_000);

  it.concurrent("the page loads at most two parts at once and stops on the first failure", async () => {
    const lines = await output("day-03/21-named-loads");
    expect(Math.max(...numbers(lines, /\((\d+) in flight\)/))).toBe(2);
    expect(indexOf(lines, "loading reviews")).toBeGreaterThan(
      indexOf(lines, "stock loaded"),
    );
    expect(lines).toContainEqual(
      expect.stringContaining("page ready: Product 42, 12 in stock, 2 reviews"),
    );
    const failure = lines.slice(indexOf(lines, "product page 7"));
    expect(failure).toContainEqual(
      expect.stringContaining("product interrupted"),
    );
    expect(failure.some((line) => line.includes("loading reviews"))).toBe(
      false,
    );
    expect(failure.at(-1)).toContain("page failed: Stock service is down");
  }, 15_000);

  it.concurrent("only the shared limit makes Bob wait for Alice to cancel", async () => {
    const lines = await output("day-03/23-shared-limit");
    const split = indexOf(lines, "Three requests shared");
    const local = lines.slice(0, split);
    const shared = lines.slice(split);
    expect(indexOf(local, "Bob: product 6 fetching")).toBeLessThan(
      indexOf(local, "Alice: product 1 cancelled"),
    );
    expect(indexOf(shared, "Bob: product 4 fetching")).toBeGreaterThan(
      indexOf(shared, "Alice: product 1 cancelled"),
    );
    expect(shared.filter((line) => line.endsWith("done"))).toHaveLength(3);
  }, 15_000);

  it.concurrent("weighted imports never use more than 4 units and a gallery waits for 2 free", async () => {
    const lines = await output("day-03/22-weighted-imports");
    expect(Math.max(...numbers(lines, /\((\d+) of 4 units in use\)/))).toBe(4);
    const gallery = timeOf(lines, "product 4 (gallery, 2 units) importing");
    for (const small of [5, 6, 8]) {
      expect(gallery).toBeGreaterThan(
        timeOf(lines, `product ${small} (1 unit) importing`),
      );
    }
    expect(gallery).toBeGreaterThanOrEqual(timeOf(lines, "product 2 imported"));
    expect(lines.filter((line) => / imported \(/.test(line)).length).toBe(8);
    expect(lines.at(-1)).toContain("import finished");
  }, 15_000);
});
