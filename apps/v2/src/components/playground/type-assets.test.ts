import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { Schema } from "effect";
import { version } from "effect/package.json";
import { effectTypeAssets } from "../../lib/playground-type-assets";
import { TypeAssets } from "./type-assets";

describe("playground Effect declarations", () => {
  it("serves the actual installed version and declaration source", async () => {
    const assets = Schema.decodeUnknownSync(TypeAssets)(await effectTypeAssets());
    const root = dirname(createRequire(import.meta.url).resolve("effect/package.json"));
    expect(assets.version).toBe(version);
    for (const path of ["dist/Effect.d.ts", "dist/Schema.d.ts", "dist/Stream.d.ts"]) {
      expect(assets.files[path]).toBe(await readFile(join(root, path), "utf8"));
    }
    expect(assets.files["index.d.ts"]).toBe('export * from "./dist/index";');
    expect(assets.parser?.["stream.d.ts"]).toContain("EventSourceParserStream");
    expect(assets.parser?.["types.d.ts"]).toContain("EventSourceMessage");
    expect(Object.keys(assets.files).every((path) => path.endsWith(".d.ts"))).toBe(true);
  });

  it("rejects malformed declaration payloads", () => {
    expect(() =>
      Schema.decodeUnknownSync(TypeAssets)({ version: "4.2.0", files: { "index.d.ts": 1 } }),
    ).toThrow();
  });
});
