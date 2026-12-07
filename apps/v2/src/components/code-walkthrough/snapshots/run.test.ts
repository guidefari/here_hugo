import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findSnapshot, snapshots } from "./index";
import type { Snapshot } from "./index";

const run = promisify(execFile);
const effectPackage = dirname(createRequire(import.meta.url).resolve("effect/package.json"));

let root = "";

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "walkthrough-snapshots-"));
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

async function runSnapshot(snapshot: Snapshot): Promise<ReadonlyArray<string>> {
  const directory = join(root, snapshot.id);
  for (const [name, contents] of Object.entries(snapshot.files)) {
    await mkdir(dirname(join(directory, name)), { recursive: true });
    await writeFile(join(directory, name), contents);
  }
  await mkdir(join(directory, "node_modules"));
  await symlink(effectPackage, join(directory, "node_modules", "effect"), "dir");
  const { stdout } = await run(
    "node",
    ["--experimental-strip-types", "--disable-warning=ExperimentalWarning", snapshot.entry],
    { cwd: directory, timeout: 10_000 },
  );
  return stdout.trimEnd().split("\n");
}

const outputs = new Map<string, Promise<ReadonlyArray<string>>>();
function output(id: string): Promise<ReadonlyArray<string>> {
  const cached = outputs.get(id);
  if (cached) {
    return cached;
  }
  const snapshot = findSnapshot(id);
  const lines = snapshot ? runSnapshot(snapshot) : Promise.reject(new Error(`No snapshot ${id}`));
  outputs.set(id, lines);
  return lines;
}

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

describe("running snapshots under Node", () => {
  it.concurrent.each(snapshots)(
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
