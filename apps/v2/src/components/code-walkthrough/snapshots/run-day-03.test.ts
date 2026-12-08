import { describe, expect, it } from "vitest";
import { snapshots } from "./index";
import { snapshotRunner } from "./run-snapshot";

const output = snapshotRunner();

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
    "day-03/07-pool-unwired": { limit: 3, result: "import rejected" },
    "day-03/08-pool-uncoordinated": { limit: 3, result: "import rejected" },
    "day-03/10-effect-foreach": { limit: 3, result: "import finished" },
    "day-03/11-effect-cancel": { limit: 3, result: "import rejected" },
    "day-03/12-effect-failure": { limit: 3, result: "import rejected" },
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
    },
    15_000,
  );

  it.concurrent("the first-try pool lets running imports save after the user cancels", async () => {
    const lines = await output("day-03/07-pool-unwired");
    const cancelled = lines.findIndex((line) => line.includes("user cancels"));
    expect(cancelled).toBeGreaterThan(0);
    const after = lines.slice(cancelled);
    expect(after.filter((line) => / saved$/.test(line))).toHaveLength(3);
    expect(after.some((line) => / fetching /.test(line))).toBe(false);
    expect(lines.some((line) => line.includes("stopping"))).toBe(false);
    expect(lines.at(-1)).toContain("import rejected");
  });

  it.concurrent("the first-try failure pool keeps importing after a product fails", async () => {
    const lines = await output("day-03/08-pool-uncoordinated");
    const failed = lines.findIndex((line) => line.includes("product 5 failed"));
    expect(failed).toBeGreaterThan(0);
    const after = lines.slice(failed);
    expect(after.filter((line) => / saved$/.test(line))).toHaveLength(4);
    expect(lines.some((line) => line.includes("stopping"))).toBe(false);
    expect(lines.at(-1)).toContain("import rejected");
  });

  it.concurrent.each(["11-effect-cancel", "12-effect-failure"])(
    "Effect %s returns only after every import stops",
    async (snapshot) => {
      const lines = await output(`day-03/${snapshot}`);
      expect(lines.some((line) => line.includes("stopped"))).toBe(true);
      expect(lines.at(-1)).toContain("import rejected");
    },
  );
});
