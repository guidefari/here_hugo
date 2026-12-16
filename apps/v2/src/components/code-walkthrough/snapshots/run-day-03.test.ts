import { describe, expect, it } from "vitest";
import { poolTiming } from "../../concurrency-demo/run";
import { snapshots } from "./index";
import { snapshotRunner } from "./run-snapshot";

const output = snapshotRunner();

function elapsedMs(lines: ReadonlyArray<string>, event: string) {
  const line = lines.find((entry) => entry.includes(event));
  if (!line) {
    throw new Error(`Missing event: ${event}`);
  }
  return Number(line.slice(1, line.indexOf("s]"))) * 1000;
}

const mostInProgress = (lines: ReadonlyArray<string>) =>
  Math.max(
    ...lines.map((line) =>
      Number(/\((\d+) in progress\)/.exec(line)?.[1] ?? 0),
    ),
  );

const expected = new Map(
  Object.entries({
    "day-03/02-one-at-a-time": { limit: 1, result: "import finished" },
    "day-03/03-promise-all": { limit: 8, result: "import finished" },
    "day-03/04-worker-pool": { limit: 3, result: "import finished" },
    "day-03/06-pool-cancel": { limit: 3, result: "import rejected" },
    "day-03/07-pool-unwired": { limit: 3, result: "import rejected" },
    "day-03/08-pool-uncoordinated": { limit: 3, result: "import rejected" },
    "day-03/09-pool-failure": { limit: 3, result: "import rejected" },
    "day-03/10-effect-foreach": { limit: 3, result: "import finished" },
    "day-03/11-effect-cancel": { limit: 3, result: "import rejected" },
    "day-03/12-effect-failure": { limit: 3, result: "import rejected" },
    "day-03/15-effect-finish-current": { limit: 3, result: "import rejected" },
    "day-03/16-effect-validate": { limit: 3, result: "import rejected" },
  }),
);

describe("running Day 3 snapshots under Node", () => {
  it.concurrent.each(snapshots.filter(({ id }) => expected.has(id)))(
    "$id runs and respects its concurrency limit",
    async (snapshot) => {
      const lines = await output(snapshot.id);
      const outcome = expected.get(snapshot.id);
      expect(outcome).toBeDefined();
      expect(mostInProgress(lines)).toBe(outcome?.limit);
      expect(
        lines.some((line) => line.includes(outcome?.result ?? "missing")),
      ).toBe(true);
      expect(lines.every((line) => /^\[\d+\.\d{2}s\] /.test(line))).toBe(true);
      const start = elapsedMs(lines, "product 1 fetching");
      const fetched = elapsedMs(lines, "product 1 fetched");
      const saved = elapsedMs(lines, "product 1 saved");
      expect(Math.abs(fetched - start - poolTiming.fetchMs(1))).toBeLessThan(
        300,
      );
      expect(Math.abs(saved - fetched - poolTiming.saveMs)).toBeLessThan(300);
      for (const id of [2, 3, 4, 5, 6, 7, 8]) {
        if (!lines.some((line) => line.includes(`product ${id} fetched`))) {
          continue;
        }
        const duration =
          elapsedMs(lines, `product ${id} fetched`) -
          elapsedMs(lines, `product ${id} fetching`);
        expect(Math.abs(duration - poolTiming.fetchMs(id))).toBeLessThan(300);
      }
    },
    35_000,
  );

  it.concurrent("the pool stops running imports before reporting cancellation", async () => {
    const lines = await output("day-03/06-pool-cancel");
    const cancelled = lines.findIndex((line) => line.includes("user cancels"));
    expect(cancelled).toBeGreaterThan(0);
    expect(
      lines
        .filter((line) => / saved$/.test(line))
        .map((line) => Number(/product (\d+) saved$/.exec(line)?.[1]))
        .sort((a, b) => a - b),
    ).toEqual([1, 2, 3]);
    for (const id of [4, 5, 6]) {
      const stopping = lines.findIndex((line) =>
        line.includes(`product ${id} stopping`),
      );
      const stopped = lines.findIndex((line) =>
        line.includes(`product ${id} stopped`),
      );
      expect(stopping).toBeGreaterThan(cancelled);
      expect(stopped).toBeGreaterThan(stopping);
      expect(stopped).toBeLessThan(lines.length - 1);
      expect(
        elapsedMs(lines, `product ${id} stopped`) -
          elapsedMs(lines, `product ${id} stopping`),
      ).toBeLessThan(300);
    }
    for (const id of [7, 8]) {
      expect(
        lines.some((line) => line.includes(`product ${id} fetching`)),
      ).toBe(false);
    }
    expect(lines.at(-1)).toContain("import rejected");
  }, 15_000);

  it.concurrent.each(["07-pool-unwired", "15-effect-finish-current"])(
    "%s finishes current imports before reporting cancellation",
    async (snapshot) => {
      const lines = await output(`day-03/${snapshot}`);
      const cancelled = lines.findIndex((line) =>
        line.includes("user cancels"),
      );
      expect(cancelled).toBeGreaterThan(0);
      expect(Math.abs(elapsedMs(lines, "user cancels") - 4000)).toBeLessThan(
        300,
      );
      const after = lines.slice(cancelled);
      expect(
        after
          .filter((line) => / saved$/.test(line))
          .map((line) => Number(/product (\d+) saved$/.exec(line)?.[1]))
          .sort((a, b) => a - b),
      ).toEqual([4, 5, 6]);
      expect(after.some((line) => / fetching /.test(line))).toBe(false);
      for (const id of [7, 8]) {
        expect(
          lines.some((line) => line.includes(`product ${id} fetching`)),
        ).toBe(false);
      }
      expect(lines.some((line) => line.includes("stopping"))).toBe(false);
      expect(lines.at(-1)).toContain("import rejected");
    },
    15_000,
  );

  it.concurrent("the first-try failure pool keeps importing after a product fails", async () => {
    const lines = await output("day-03/08-pool-uncoordinated");
    const failed = lines.findIndex((line) => line.includes("product 5 failed"));
    expect(failed).toBeGreaterThan(0);
    expect(
      Math.abs(
        elapsedMs(lines, "product 5 failed") -
          elapsedMs(lines, "product 5 fetching") -
          1000,
      ),
    ).toBeLessThan(300);
    const after = lines.slice(failed);
    expect(after.filter((line) => / saved$/.test(line))).toHaveLength(4);
    expect(lines.some((line) => line.includes("stopping"))).toBe(false);
    expect(lines.some((line) => line.includes("import rejected"))).toBe(true);
    expect(lines.at(-1)).toContain(
      'report: {"saved":[1,2,3,4,6,7,8],"failed":[5],"remaining":[]}',
    );
  }, 15_000);

  it.concurrent("Effect.validate imports every product before reporting failure", async () => {
    const lines = await output("day-03/16-effect-validate");
    const failed = lines.findIndex((line) => line.includes("product 5 failed"));
    const rejected = lines.findIndex((line) =>
      line.includes("import rejected"),
    );
    expect(failed).toBeGreaterThan(0);
    for (const id of [1, 2, 3, 4, 6, 7, 8]) {
      const saved = lines.findIndex((line) =>
        line.includes(`product ${id} saved`),
      );
      expect(saved).toBeGreaterThan(0);
      expect(saved).toBeLessThan(rejected);
    }
    for (const id of [7, 8]) {
      expect(
        lines.findIndex((line) => line.includes(`product ${id} fetching`)),
      ).toBeGreaterThan(failed);
    }
    expect(lines.some((line) => line.includes("stopping"))).toBe(false);
    expect(lines.at(-1)).toContain(
      'report: {"saved":[1,2,3,4,6,7,8],"failed":[5],"remaining":[]}',
    );
  }, 15_000);

  it.concurrent.each([
    "09-pool-failure",
    "11-effect-cancel",
    "12-effect-failure",
  ])(
    "%s returns only after every import stops",
    async (snapshot) => {
      const lines = await output(`day-03/${snapshot}`);
      const stoppedLines = lines.filter((line) =>
        /product \d+ stopped$/.test(line),
      );
      expect(stoppedLines.length).toBeGreaterThan(0);
      const rejected = lines.findIndex((line) =>
        line.includes("import rejected"),
      );
      for (const line of stoppedLines) {
        const id = Number(/product (\d+) stopped$/.exec(line)?.[1]);
        const stopping = lines.findIndex((entry) =>
          entry.includes(`product ${id} stopping`),
        );
        const stopped = lines.indexOf(line);
        expect(stopping).toBeGreaterThanOrEqual(0);
        expect(stopped).toBeGreaterThan(stopping);
        expect(stopped).toBeLessThan(rejected);
        expect(
          elapsedMs(lines, `product ${id} stopped`) -
            elapsedMs(lines, `product ${id} stopping`),
        ).toBeLessThan(300);
      }
      expect(lines.some((line) => line.includes("import rejected"))).toBe(true);
      if (snapshot !== "11-effect-cancel") {
        expect(lines.at(-1)).toContain(
          'report: {"saved":[1,2,3],"failed":[5],"remaining":[4,6,7,8]}',
        );
      } else {
        expect(lines.at(-1)).toContain("import rejected");
      }
    },
    15_000,
  );
});
