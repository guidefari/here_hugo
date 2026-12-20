import { Schema } from "effect";
import { describe, expect, it } from "vitest";
import contractsSource from "../../concurrency-demo/contracts.ts?raw";
import effectSource from "./day-03/10-effect-foreach/src/products/import-products.ts?raw";
import effectProductSource from "../../concurrency-demo/effect-product.ts?raw";
import effectCancellationSource from "../../concurrency-demo/effect-cancellation.ts?raw";
import productSource from "../../concurrency-demo/product.ts?raw";
import typescriptSource from "../../concurrency-demo/typescript.ts?raw";
import unwiredSource from "../../concurrency-demo/typescript-unwired.ts?raw";
import uncoordinatedSource from "../../concurrency-demo/typescript-uncoordinated.ts?raw";
import unboundedSource from "../../concurrency-demo/unbounded.ts?raw";
import { timing as typescriptTiming } from "./day-03/02-one-at-a-time/simulate";
import { timing as effectTiming } from "./day-03/10-effect-foreach/simulation/scenario";
import { findSnapshot, snapshots } from "./index";

const day03 = snapshots.filter(({ id }) => /^day-03\/(0|1)\d-/.test(id));
const poolSnapshots = day03.filter(
  ({ id }) =>
    id !== "day-03/13-effect-cleanup" && id !== "day-03/14-typescript-cleanup",
);

const demoSource = (source: string) =>
  source
    .replaceAll('"./contracts.ts"', '"./contracts"')
    .replaceAll('"./product.ts"', '"./effect-product"')
    .replaceAll('"./import-products.ts"', '"./effect"');

const conceptSources = new Map(
  Object.entries({
    "day-03/03-promise-all": unboundedSource,
    "day-03/04-worker-pool": typescriptSource,
    "day-03/06-pool-cancel": typescriptSource,
    "day-03/07-pool-unwired": unwiredSource,
    "day-03/08-pool-uncoordinated": uncoordinatedSource,
    "day-03/09-pool-failure": typescriptSource,
    "day-03/10-effect-foreach": effectSource,
    "day-03/11-effect-cancel": effectSource,
    "day-03/12-effect-failure": effectSource,
  }),
);

describe("snapshots", () => {
  it("uses the same per-product timing in both standalone simulations", () => {
    const expected = [2000, 1600, 2400, 1900, 2300, 1700, 2200, 1800];
    for (const timing of [typescriptTiming, effectTiming]) {
      expect(expected.map((_, index) => timing.fetchMs(index + 1))).toEqual(
        expected,
      );
      expect(timing.fetchMs(0)).toBe(2000);
      expect(timing.fetchMs(9)).toBe(2000);
      expect(timing.saveMs).toBe(1000);
    }
  });

  it("lists every Day 3 snapshot with a title", () => {
    expect(day03.map((snapshot) => snapshot.id)).toEqual([
      "day-03/02-one-at-a-time",
      "day-03/03-promise-all",
      "day-03/04-worker-pool",
      "day-03/06-pool-cancel",
      "day-03/07-pool-unwired",
      "day-03/08-pool-uncoordinated",
      "day-03/09-pool-failure",
      "day-03/10-effect-foreach",
      "day-03/11-effect-cancel",
      "day-03/12-effect-failure",
      "day-03/13-effect-cleanup",
      "day-03/14-typescript-cleanup",
      "day-03/15-effect-finish-current",
      "day-03/16-effect-validate",
    ]);
    for (const snapshot of snapshots) {
      expect(snapshot.title).not.toBe(snapshot.id);
    }
    expect(findSnapshot("day-03/04-worker-pool")?.entry).toBe("main.ts");
    expect(findSnapshot("day-03/16-effect-validate")?.entry).toBe(
      "src/index.ts",
    );
    expect(findSnapshot("day-03/missing")).toBeUndefined();
  });

  it.each(snapshots)("$id has a runnable package and entry", (snapshot) => {
    expect(snapshot.files[snapshot.entry]).toBeDefined();
    const manifest = Schema.decodeUnknownSync(
      Schema.fromJsonString(Schema.Unknown),
    )(snapshot.files["package.json"] ?? "null");
    const usesEffect = Object.values(snapshot.files).some((source) =>
      source.includes('from "effect"'),
    );
    expect(snapshot.title).toMatch(/^Day \d: /);
    const sse = /^day-04\/(01-typescript|02-effect)$/.test(snapshot.id);
    const loopback = sse || snapshot.id === "day-04/11-recovery";
    const baseManifest = {
      name: `effect-pilled-${snapshot.id.replace("/", "-")}`,
      description: snapshot.title,
      private: true,
      type: "module",
      scripts: { start: `tsx ${snapshot.entry}` },
      devDependencies: loopback
        ? { "@types/node": "26.1.1", tsx: "4.23.15" }
        : { tsx: "4.23.15" },
    };
    const dependencies: Record<string, string> = {};
    if (usesEffect) {
      dependencies.effect = "4.2.0";
    }
    if (sse) {
      dependencies["eventsource-parser"] = "4.1.3";
    }
    expect(manifest).toEqual(
      usesEffect || sse ? { ...baseManifest, dependencies } : baseManifest,
    );
    const sources = Object.values(snapshot.files);
    for (const source of sources) {
      const checked = loopback
        ? source.replaceAll("http://127.0.0.1:", "")
        : source;
      expect(checked).not.toMatch(/\bBun\b|from "bun"|https?:\/\//);
    }
    if (loopback) {
      expect(sources.some((source) => source.includes("127.0.0.1"))).toBe(true);
    } else if (sources.some((source) => /\bfetch\(/.test(source))) {
      expect(
        sources.some((source) => source.includes("globalThis.fetch =")),
      ).toBe(true);
    }
  });

  it.each(poolSnapshots)(
    "$id copies the shared files unchanged",
    (snapshot) => {
      const first = poolSnapshots.find(
        (entry) =>
          entry.id.includes("effect-") === snapshot.id.includes("effect-"),
      );
      const effect = snapshot.id.includes("effect-");
      for (const name of [
        effect ? "simulation/scenario.ts" : "simulate.ts",
        ...(effect ? ["simulation/supplier.ts"] : []),
        "tsconfig.json",
      ]) {
        expect(snapshot.files[name]).toBe(first?.files[name]);
      }
      if (!snapshot.id.includes("effect-")) {
        expect(demoSource(snapshot.files["contracts.ts"] ?? "")).toBe(
          contractsSource,
        );
      }
      const expectedProduct = snapshot.id.includes("effect-")
        ? effectProductSource
        : productSource;
      expect(
        demoSource(
          snapshot.files[
            effect ? "src/products/import-product.ts" : "product.ts"
          ] ?? "",
        ),
      ).toBe(expectedProduct);
    },
  );

  it.each(poolSnapshots.filter(({ id }) => id.includes("effect-")))(
    "$id runs native Effects without promise adapters",
    (snapshot) => {
      for (const source of Object.values(snapshot.files)) {
        expect(source).not.toMatch(/\bPromise\b|Effect\.tryPromise/);
      }
      expect(snapshot.files["simulation/supplier.ts"]).toContain(
        "Effect.onInterrupt",
      );
    },
  );

  it.each([...conceptSources])(
    "%s shows the same code as the walkthrough",
    (id, source) => {
      const snapshot = findSnapshot(id);
      const path = id.includes("effect-")
        ? "src/products/import-products.ts"
        : "import-products.ts";
      expect(demoSource(snapshot?.files[path] ?? "")).toBe(source);
    },
  );

  it("uses the same fiber cancellation boundary as the live demo", () => {
    const snapshot = findSnapshot("day-03/11-effect-cancel");
    expect(demoSource(snapshot?.files["src/cancel.ts"] ?? "")).toBe(
      effectCancellationSource,
    );
    expect(snapshot?.files["src/index.ts"]).toContain(
      "runImport(importProducts, onCancel)",
    );
    expect(snapshot?.files["src/cancel.ts"]).toContain(
      "Fiber.interrupt(importFiber)",
    );
  });

  it("finishes current Effect imports using the same cancellation boundary", () => {
    const snapshot = findSnapshot("day-03/15-effect-finish-current");
    expect(demoSource(snapshot?.files["src/cancel.ts"] ?? "")).toBe(
      effectCancellationSource,
    );
    expect(snapshot?.files["src/index.ts"]).toContain(
      "runImport(importProducts, onCancel)",
    );
    expect(snapshot?.files["src/products/import-products.ts"]).toContain(
      "Effect.uninterruptible(importProduct(id))",
    );
  });

  it("uses Effect.validate with bounded concurrency", () => {
    const snapshot = findSnapshot("day-03/16-effect-validate");
    expect(snapshot?.files["src/products/import-products.ts"]).toContain(
      "Effect.validate(productIds, importProduct, {\n  concurrency: 3,\n  discard: true,",
    );
  });

  it.each(
    snapshots.filter(
      ({ id, entry }) => id.startsWith("day-03/") && entry === "src/index.ts",
    ),
  )(
    "$id separates its source from simulation in the runnable file tree",
    (snapshot) => {
      expect(
        Object.keys(snapshot.files).some((path) =>
          path.startsWith("simulation/"),
        ),
      ).toBe(true);
      expect(snapshot.files["main.ts"]).toBeUndefined();
      expect(snapshot.files["products.ts"]).toBeUndefined();
      expect(
        Object.keys(snapshot.files).filter((path) => path.endsWith(".ts")),
      ).not.toContain("simulate.ts");
    },
  );
});
