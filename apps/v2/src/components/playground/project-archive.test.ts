import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { applyEdits } from "./edits";
import { projectArchive } from "./project-archive";

describe("projectArchive", () => {
  it("packages the current editor files in one named folder", async () => {
    const files = applyEdits(
      { "main.ts": "original", "src/nested.ts": "café", "package.json": "{}" },
      { "main.ts": "edited", "extra.ts": "not in project" },
    );
    const download = projectArchive("day-03/04-worker-pool", files);
    expect(download.name).toBe("day-03-04-worker-pool.zip");
    expect(download.type).toBe("application/zip");
    const archive = unzipSync(new Uint8Array(await download.arrayBuffer()));
    expect(
      Object.fromEntries(Object.entries(archive).map(([path, bytes]) => [path, strFromU8(bytes)])),
    ).toEqual({
      "day-03-04-worker-pool/main.ts": "edited",
      "day-03-04-worker-pool/src/nested.ts": "café",
      "day-03-04-worker-pool/package.json": "{}",
    });
  });

  it.each([
    "../secret",
    "/absolute",
    "src/../../secret",
    String.raw`src\..\secret`,
    "src//file",
    "src/./file",
    "C:/file",
    "nul.txt",
    "src/file.",
    "src/\u0000file",
  ])("rejects unsafe file path %s", (path) => {
    expect(() => projectArchive("day-03/04-worker-pool", { [path]: "x" })).toThrow(
      "Invalid project archive path",
    );
  });

  it.each(["../escape", "/absolute", "day-03/../../escape", String.raw`day-03\name`])(
    "rejects unsafe project id %s",
    (id) => {
      expect(() => projectArchive(id, { "main.ts": "x" })).toThrow("Invalid project archive path");
    },
  );
});
