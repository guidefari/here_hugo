import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { Schema } from "effect";
import { afterAll, beforeAll } from "vitest";
import { findSnapshot } from "./index";
import type { Snapshot } from "./index";

const run = promisify(execFile);
const require = createRequire(import.meta.url);
const decodeManifest = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      dependencies: Schema.optional(
        Schema.Record(Schema.String, Schema.String),
      ),
    }),
  ),
);

async function runSnapshot(
  root: string,
  snapshot: Snapshot,
): Promise<ReadonlyArray<string>> {
  const directory = join(root, snapshot.id);
  for (const [name, contents] of Object.entries(snapshot.files)) {
    await mkdir(dirname(join(directory, name)), { recursive: true });
    await writeFile(join(directory, name), contents);
  }
  await mkdir(join(directory, "node_modules"));
  const manifest = decodeManifest(snapshot.files["package.json"]);
  for (const name of ["effect", "eventsource-parser"]) {
    if (manifest.dependencies?.[name]) {
      await symlink(
        dirname(require.resolve(`${name}/package.json`)),
        join(directory, "node_modules", name),
        "dir",
      );
    }
  }
  const { stdout } = await run(
    "node",
    [
      "--experimental-strip-types",
      "--disable-warning=ExperimentalWarning",
      snapshot.entry,
    ],
    { cwd: directory, timeout: 30_000 },
  );
  return stdout.trimEnd().split("\n");
}

export function snapshotRunner(): (
  id: string,
) => Promise<ReadonlyArray<string>> {
  let root = "";
  const outputs = new Map<string, Promise<ReadonlyArray<string>>>();

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "walkthrough-snapshots-"));
  });

  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  return (id) => {
    const cached = outputs.get(id);
    if (cached) {
      return cached;
    }
    const snapshot = findSnapshot(id);
    const lines = snapshot
      ? runSnapshot(root, snapshot)
      : Promise.reject(new Error(`No snapshot ${id}`));
    outputs.set(id, lines);
    return lines;
  };
}
