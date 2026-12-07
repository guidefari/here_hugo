import { describe, expect, it } from "vitest";
import { snapshots } from "./index";
import { snapshotRunner } from "./run-snapshot";

const output = snapshotRunner();

const mostInProgress = (lines: ReadonlyArray<string>) =>
  Math.max(...lines.map((line) => Number(/\((\d+) in progress\)/.exec(line)?.[1] ?? 0)));

const expected: Readonly<Record<string, { readonly limit: number; readonly result: string }>> = {
  "day-03/02-one-at-a-time": { limit: 1, result: "import finished" },
  "day-03/03-promise-all": { limit: 8, result: "import finished" },
  "day-03/04-worker-pool": { limit: 3, result: "import finished" },
  "day-03/07-pool-cancel": { limit: 3, result: "import rejected" },
  "day-03/08-pool-failure": { limit: 3, result: "import rejected" },
  "day-03/10-effect-foreach": { limit: 3, result: "import finished" },
  "day-03/11-effect-cancel": { limit: 3, result: "import rejected" },
  "day-03/12-effect-failure": { limit: 3, result: "import rejected" },
};

describe("running Day 3 snapshots under Node", () => {
  it.concurrent.each(snapshots.filter(({ id }) => id.startsWith("day-03/")))(
    "$id runs and respects its concurrency limit",
    async (snapshot) => {
      const lines = await output(snapshot.id);
      const outcome = expected[snapshot.id];
      expect(outcome).toBeDefined();
      expect(mostInProgress(lines)).toBe(outcome?.limit);
      expect(lines.some((line) => line.includes(outcome?.result ?? "missing"))).toBe(true);
      expect(lines.every((line) => /^\[\d+\.\d{2}s\] /.test(line))).toBe(true);
    },
    15_000,
  );

  it.concurrent("the TypeScript pool returns only after every worker stops", async () => {
    const lines = await output("day-03/07-pool-cancel");
    expect(lines.at(-1)).toContain("import rejected");
  });

  it.concurrent("Effect returns before the wrapped promises finish stopping", async () => {
    const lines = await output("day-03/11-effect-cancel");
    expect(lines.at(-1)).toContain("stopped");
    expect(lines.findIndex((line) => line.includes("import rejected"))).toBeLessThan(
      lines.findIndex((line) => line.includes("stopped")),
    );
  });
});
