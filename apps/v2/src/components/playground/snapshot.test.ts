import { describe, expect, it } from "vitest";
import {
  isSnapshotId,
  orderedPaths,
  parseSnapshot,
  parseSnapshotIndex,
  snapshotUrl,
} from "./snapshot";

const fixture = {
  id: "day-03/04-worker-pool",
  title: "Worker pool",
  entry: "main.ts",
  files: {
    "package.json": '{ "type": "module", "scripts": { "start": "tsx main.ts" } }',
    "main.ts": 'import { pool } from "./pool.ts";\nawait pool();\n',
    "pool.ts": "export const pool = async () => console.log('done');\n",
    "lib/clock.ts": "export const now = () => 0;\n",
  },
};

describe("parseSnapshot", () => {
  it("accepts the contract shape", () => {
    expect(parseSnapshot(fixture)).toEqual(fixture);
  });

  it("rejects malformed ids, missing fields and non-string files", () => {
    expect(parseSnapshot({ ...fixture, id: "../etc/passwd" })).toBeUndefined();
    expect(parseSnapshot({ ...fixture, title: 3 })).toBeUndefined();
    expect(parseSnapshot({ ...fixture, files: { "main.ts": 1 } })).toBeUndefined();
    expect(parseSnapshot({ ...fixture, files: {} })).toBeUndefined();
    expect(parseSnapshot(null)).toBeUndefined();
  });

  it("rejects file paths that escape the project", () => {
    expect(parseSnapshot({ ...fixture, files: { "../main.ts": "" } })).toBeUndefined();
    expect(parseSnapshot({ ...fixture, files: { "/main.ts": "" } })).toBeUndefined();
    expect(parseSnapshot({ ...fixture, files: { "a//b.ts": "" } })).toBeUndefined();
  });
});

describe("snapshot ids", () => {
  it("only allows <day>/<slug>", () => {
    expect(isSnapshotId("day-03/04-worker-pool")).toBe(true);
    expect(isSnapshotId("day-03")).toBe(false);
    expect(isSnapshotId("day-03/../x")).toBe(false);
    expect(isSnapshotId("Day-03/x")).toBe(false);
  });

  it("maps ids to the static JSON path", () => {
    expect(snapshotUrl("day-03/04-worker-pool")).toBe("/play/snapshots/day-03/04-worker-pool.json");
  });
});

describe("parseSnapshotIndex", () => {
  it("keeps valid entries and drops the rest", () => {
    expect(
      parseSnapshotIndex([
        { id: "day-03/04-worker-pool", title: "Worker pool" },
        { id: "nope", title: "Bad id" },
        { id: "day-01/01-retry" },
        "junk",
      ]),
    ).toEqual([{ id: "day-03/04-worker-pool", title: "Worker pool" }]);
  });

  it("returns an empty list for anything that isn't an array", () => {
    expect(parseSnapshotIndex({ snapshots: [] })).toEqual([]);
  });
});

describe("orderedPaths", () => {
  it("puts the entry first and package.json last", () => {
    const snapshot = parseSnapshot(fixture);
    expect(snapshot && orderedPaths(snapshot)).toEqual([
      "main.ts",
      "lib/clock.ts",
      "pool.ts",
      "package.json",
    ]);
  });
});
