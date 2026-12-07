import { Schema } from "effect";
import { describe, expect, it } from "vitest";
import contractsSource from "../../concurrency-demo/contracts.ts?raw";
import effectSource from "../../concurrency-demo/effect.ts?raw";
import productSource from "../../concurrency-demo/product.ts?raw";
import typescriptSource from "../../concurrency-demo/typescript.ts?raw";
import unboundedSource from "../../concurrency-demo/unbounded.ts?raw";
import { findSnapshot, snapshots } from "./index";

const day03 = snapshots.filter(({ id }) => id.startsWith("day-03/"));

const demoSource = (source: string) => source.replaceAll('"./contracts.ts"', '"./contracts"');

const conceptSources = new Map(
  Object.entries({
    "day-03/03-promise-all": unboundedSource,
    "day-03/04-worker-pool": typescriptSource,
    "day-03/07-pool-cancel": typescriptSource,
    "day-03/08-pool-failure": typescriptSource,
    "day-03/10-effect-foreach": effectSource,
    "day-03/11-effect-cancel": effectSource,
    "day-03/12-effect-failure": effectSource,
  }),
);

describe("snapshots", () => {
  it("lists every Day 3 snapshot with a title", () => {
    expect(day03.map((snapshot) => snapshot.id)).toEqual([
      "day-03/02-one-at-a-time",
      "day-03/03-promise-all",
      "day-03/04-worker-pool",
      "day-03/07-pool-cancel",
      "day-03/08-pool-failure",
      "day-03/10-effect-foreach",
      "day-03/11-effect-cancel",
      "day-03/12-effect-failure",
    ]);
    for (const snapshot of snapshots) {
      expect(snapshot.title).not.toBe(snapshot.id);
    }
    expect(findSnapshot("day-03/04-worker-pool")?.entry).toBe("main.ts");
    expect(findSnapshot("day-03/missing")).toBeUndefined();
  });

  it.each(snapshots)("$id has a runnable package and entry", (snapshot) => {
    expect(snapshot.files[snapshot.entry]).toBeDefined();
    const manifest = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown))(
      snapshot.files["package.json"] ?? "null",
    );
    const usesEffect = Object.values(snapshot.files).some((source) =>
      source.includes('from "effect"'),
    );
    expect(snapshot.title).toMatch(/^Day \d: /);
    const baseManifest = {
      name: `effect-pilled-${snapshot.id.replace("/", "-")}`,
      description: snapshot.title,
      private: true,
      type: "module",
      scripts: { start: "tsx main.ts" },
      devDependencies: { tsx: "4.23.15" },
    };
    expect(manifest).toEqual(
      usesEffect ? { ...baseManifest, dependencies: { effect: "4.2.0" } } : baseManifest,
    );
    const sources = Object.values(snapshot.files);
    for (const source of sources) {
      expect(source).not.toMatch(/\bBun\b|from "bun"|https?:\/\//);
    }
    if (sources.some((source) => /\bfetch\(/.test(source))) {
      expect(sources.some((source) => source.includes("globalThis.fetch ="))).toBe(true);
    }
  });

  it.each(day03)("$id copies the shared files unchanged", (snapshot) => {
    const [first] = day03;
    for (const name of ["simulate.ts", "tsconfig.json"]) {
      expect(snapshot.files[name]).toBe(first?.files[name]);
    }
    expect(demoSource(snapshot.files["contracts.ts"] ?? "")).toBe(contractsSource);
    expect(demoSource(snapshot.files["product.ts"] ?? "")).toBe(productSource);
  });

  it.each([...conceptSources])("%s shows the same code as the walkthrough", (id, source) => {
    const snapshot = findSnapshot(id);
    expect(demoSource(snapshot?.files["import-products.ts"] ?? "")).toBe(source);
  });
});
