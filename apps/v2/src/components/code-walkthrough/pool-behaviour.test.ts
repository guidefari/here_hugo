import { expect, it } from "vitest";
import { importProducts as typescriptProgram } from "../concurrency-demo/typescript";
import { Effect } from "effect";
import { makeImportOne } from "../concurrency-demo/product";
import { makeImportOne as makeEffectImportOne } from "../concurrency-demo/effect-product";
import type { ImportProduct, ImportOptions } from "../concurrency-demo/contracts";
import type { ImportProduct as EffectImportProduct } from "../concurrency-demo/effect-product";
import { applyPoolEvent, idlePool, poolResult, productIds } from "./pool-state";
import type { PoolState } from "./pool-state";

interface Operations {
  readonly plain: ImportProduct;
  readonly effect: EffectImportProduct;
}

const typescript = (ids: ReadonlyArray<number>, operations: Operations, options: ImportOptions) =>
  typescriptProgram(ids, operations.plain, options);

const effect = (
  ids: ReadonlyArray<number>,
  operations: Operations,
  options: { readonly concurrency: number; readonly signal: AbortSignal },
) =>
  Effect.runPromise(
    Effect.suspend(() =>
      options.signal.aborted
        ? Effect.interrupt
        : Effect.forEach(ids, operations.effect, {
            concurrency: options.concurrency,
            discard: true,
          }),
    ),
    { signal: options.signal },
  );

function controlledProducts() {
  const started: Array<string> = [];
  const pending = new Map<
    string,
    { readonly finish: () => void; readonly fail: (error: Error) => void }
  >();
  const watchers = new Map<string, () => void>();
  const stage =
    (name: string): ImportProduct =>
    (id, { signal }) => {
      signal.throwIfAborted();
      const key = `${name}:${id}`;
      return new Promise<void>((resolve, reject) => {
        const cleanup = () => {
          signal.removeEventListener("abort", abort);
          pending.delete(key);
        };
        const abort = () => {
          cleanup();
          reject(signal.reason);
        };
        pending.set(key, {
          finish: () => {
            cleanup();
            resolve();
          },
          fail: (error) => {
            cleanup();
            reject(error);
          },
        });
        signal.addEventListener("abort", abort, { once: true });
        started.push(key);
        watchers.get(key)?.();
      });
    };
  const effectStage =
    (name: string): EffectImportProduct =>
    (id) =>
      Effect.callback<void, Error>((resume) => {
        const key = `${name}:${id}`;
        const cleanup = () => {
          pending.delete(key);
        };
        pending.set(key, {
          finish: () => {
            cleanup();
            resume(Effect.void);
          },
          fail: (error) => {
            cleanup();
            resume(Effect.fail(error));
          },
        });
        started.push(key);
        watchers.get(key)?.();
        return Effect.sync(cleanup);
      });
  return {
    started,
    pending,
    importOne: {
      plain: makeImportOne(stage("fetch"), stage("save")),
      effect: makeEffectImportOne(effectStage("fetch"), effectStage("save")),
    },
    waitFor: (key: string) =>
      started.includes(key)
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            watchers.set(key, resolve);
          }),
    finish: (key: string) => {
      const gate = pending.get(key);
      if (!gate) {
        throw new Error(`No pending operation: ${key}`);
      }
      gate.finish();
    },
  };
}

for (const [name, run] of Object.entries({ typescript, effect })) {
  it(`${name}: keeps a slot through saving before admitting another product`, async () => {
    const products = controlledProducts();
    const caller = new AbortController();
    const result = run(productIds, products.importOne, {
      concurrency: 3,
      signal: caller.signal,
    }).then(
      () => "completed",
      () => "stopped",
    );
    try {
      await products.waitFor("fetch:3");
      expect(products.started).toEqual(["fetch:1", "fetch:2", "fetch:3"]);
      products.finish("fetch:1");
      await products.waitFor("save:1");
      expect(products.started).not.toContain("fetch:4");
      products.finish("save:1");
      await products.waitFor("fetch:4");
      expect(products.started).toContain("fetch:4");
    } finally {
      caller.abort();
      expect(await result).toBe("stopped");
    }
    expect(products.pending.size).toBe(0);
    expect(products.started).not.toContain("fetch:5");
  });

  it(`${name}: cancellation settles active operations without starting waiting products`, async () => {
    const products = controlledProducts();
    const caller = new AbortController();
    const result = run(productIds, products.importOne, {
      concurrency: 3,
      signal: caller.signal,
    }).then(
      () => "completed",
      () => "cancelled",
    );
    await products.waitFor("fetch:3");
    caller.abort();
    expect(await result).toBe("cancelled");
    expect(products.started).toEqual(["fetch:1", "fetch:2", "fetch:3"]);
    expect(products.pending.size).toBe(0);
  });

  it(`${name}: a permanent failure cleans up siblings and stops admission`, async () => {
    const products = controlledProducts();
    const caller = new AbortController();
    const result = run(productIds, products.importOne, {
      concurrency: 3,
      signal: caller.signal,
    }).then(
      () => "completed",
      () => "failed",
    );
    await products.waitFor("fetch:3");
    products.pending.get("fetch:2")?.fail(new Error("Supplier unavailable"));
    expect(await result).toBe("failed");
    expect(products.pending.size).toBe(0);
    expect(products.started).toEqual(["fetch:1", "fetch:2", "fetch:3"]);
  });

  it(`${name}: imports each product once while respecting the concurrency limit`, async () => {
    const saved: Array<number> = [];
    let active = 0;
    let peak = 0;
    await run(
      productIds,
      {
        plain: async (id) => {
          active++;
          peak = Math.max(peak, active);
          await Promise.resolve();
          saved.push(id);
          active--;
        },
        effect: (id) =>
          Effect.gen(function* () {
            active++;
            peak = Math.max(peak, active);
            yield* Effect.yieldNow;
            saved.push(id);
            active--;
          }),
      },
      { concurrency: 3, signal: new AbortController().signal },
    );
    expect(peak).toBe(3);
    expect(active).toBe(0);
    expect(saved.toSorted((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it(`${name}: an already cancelled run never starts a product`, async () => {
    const products = controlledProducts();
    const caller = new AbortController();
    caller.abort();
    await expect(
      run(productIds, products.importOne, { concurrency: 3, signal: caller.signal }),
    ).rejects.toBeDefined();
    expect(products.started).toEqual([]);
  });

  if (name === "typescript") {
    it.each([0, -1, 1.5, Number.NaN])(
      `${name}: rejects invalid concurrency %s`,
      async (concurrency) => {
        const products = controlledProducts();
        await expect(
          run(productIds, products.importOne, {
            concurrency,
            signal: new AbortController().signal,
          }),
        ).rejects.toBeInstanceOf(RangeError);
        expect(products.started).toEqual([]);
      },
    );
  }
}

it("keeps saved, interrupted and never-started products distinct after cancellation", () => {
  let state = idlePool("first", 3);
  state = applyPoolEvent(state, { type: "started" });
  state = applyPoolEvent(state, { type: "begin", at: 0, id: 1, stage: "fetch" });
  state = applyPoolEvent(state, { type: "end", at: 2000, id: 1, outcome: "done" });
  state = applyPoolEvent(state, { type: "begin", at: 2000, id: 1, stage: "save" });
  state = applyPoolEvent(state, { type: "end", at: 3000, id: 1, outcome: "done" });
  state = applyPoolEvent(state, { type: "begin", at: 3000, id: 4, stage: "fetch" });
  state = applyPoolEvent(state, { type: "cancel", at: 4000 });
  state = applyPoolEvent(state, { type: "end", at: 4000, id: 4, outcome: "interrupted" });
  state = applyPoolEvent(state, { type: "settled", at: 4000, outcome: "cancelled" });
  expect(state.products.find((product) => product.id === 1)?.phase).toBe("saved");
  expect(state.products.find((product) => product.id === 4)?.phase).toBe("interrupted");
  expect(state.products.find((product) => product.id === 8)?.phase).toBe("waiting");
  expect(poolResult(state)).toEqual({
    saved: [1],
    failed: [],
    remaining: [2, 3, 4, 5, 6, 7, 8],
  });
  expect(applyPoolEvent(state, { type: "begin", at: 5000, id: 8, stage: "fetch" })).toEqual(state);
});

it("reports settled results in input order using the actual product IDs", () => {
  let state: PoolState = {
    ...idlePool("custom", 2),
    products: [
      { id: 42, slot: 0, phase: "waiting" },
      { id: 7, slot: 0, phase: "waiting" },
      { id: 99, slot: 0, phase: "waiting" },
      { id: 3, slot: 0, phase: "waiting" },
    ],
  };
  state = applyPoolEvent(state, { type: "started" });
  state = applyPoolEvent(state, { type: "begin", at: 0, id: 99, stage: "save" });
  state = applyPoolEvent(state, { type: "end", at: 1, id: 99, outcome: "done" });
  state = applyPoolEvent(state, { type: "end", at: 2, id: 7, outcome: "failed" });
  state = applyPoolEvent(state, { type: "end", at: 3, id: 42, outcome: "interrupted" });
  expect(poolResult(state)).toBeNull();
  state = applyPoolEvent(state, { type: "settled", at: 4, outcome: "failed" });
  expect(poolResult(state)).toEqual({ saved: [99], failed: [7], remaining: [42, 3] });
});

it("does not report a batch result before settling or after success", () => {
  const state = idlePool("test", 1);
  expect(poolResult(state)).toBeNull();
  expect(
    poolResult(applyPoolEvent(state, { type: "settled", at: 1, outcome: "completed" })),
  ).toBeNull();
});
