import { describe, expect, it } from "vitest";
import { parentDirectories, toFileSystemTree } from "./file-tree";

describe("toFileSystemTree", () => {
  it("nests flat paths into WebContainer directories", () => {
    expect(
      toFileSystemTree({
        "package.json": "{}",
        "main.ts": "main",
        "lib/clock.ts": "clock",
        "lib/deep/util.ts": "util",
      }),
    ).toEqual({
      "package.json": { file: { contents: "{}" } },
      "main.ts": { file: { contents: "main" } },
      lib: {
        directory: {
          "clock.ts": { file: { contents: "clock" } },
          deep: { directory: { "util.ts": { file: { contents: "util" } } } },
        },
      },
    });
  });
});

describe("parentDirectories", () => {
  it("lists each ancestor directory from the root down", () => {
    expect(parentDirectories("main.ts")).toEqual([]);
    expect(parentDirectories("lib/deep/util.ts")).toEqual(["lib", "lib/deep"]);
  });
});
