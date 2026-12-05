import { pausableClock } from "./clock";
import type { PausableClock } from "./clock";
import { importProducts as typescript } from "./typescript";
import { Effect } from "effect";
import { importProducts as effectProgram } from "./effect";
import type { ImportOptions, ImportProduct } from "./contracts";
import { importProducts as unbounded } from "./unbounded";
import { makeImportOne } from "./product";
import { productIds } from "../code-walkthrough/pool-state";
import type { PoolEvent, PoolRun } from "../code-walkthrough/pool-state";

export interface PoolTiming {
  readonly leadMs: number;
  readonly fetchMs: number;
  readonly saveMs: number;
  readonly tickMs: number;
  readonly stopMs: number;
}
export const poolTiming: PoolTiming = {
  leadMs: 400,
  fetchMs: 2000,
  saveMs: 1000,
  tickMs: 100,
  stopMs: 700,
};

const effect = (ids: ReadonlyArray<number>, importOne: ImportProduct, options: ImportOptions) =>
  options.signal.aborted
    ? Promise.reject(options.signal.reason)
    : Effect.runPromise(effectProgram(ids, importOne, options), { signal: options.signal });

export async function runPool(
  run: PoolRun,
  emit: (event: PoolEvent) => void,
  options: {
    readonly lifetime: AbortSignal;
    readonly cancel: AbortSignal;
    readonly clock?: PausableClock;
  },
  timing: PoolTiming = poolTiming,
): Promise<void> {
  const clock = options.clock ?? pausableClock();
  const sleep = clock.sleep;
  try {
    await sleep(timing.leadMs, { signal: options.lifetime });
  } catch {
    return;
  }
  const caller = new AbortController();
  const timer = new AbortController();
  const signal = AbortSignal.any([options.lifetime, caller.signal]);
  const started = clock.now();
  const at = () => Math.round(clock.now() - started);
  const send = (event: PoolEvent) => {
    if (!options.lifetime.aborted) {
      emit(event);
    }
  };
  const cancel = () => {
    if (caller.signal.aborted) {
      return;
    }
    send({ type: "cancel", at: at() });
    caller.abort();
  };
  options.cancel.addEventListener("abort", cancel, { once: true });
  if (options.cancel.aborted) {
    cancel();
  }
  const ticker = setInterval(() => send({ type: "tick", at: at() }), timing.tickMs);
  const cancelTimer =
    run.cancelAt === undefined
      ? Promise.resolve()
      : sleep(run.cancelAt, {
          signal: AbortSignal.any([timer.signal, options.lifetime]),
        }).then(cancel, () => {});
  const stopping = new Set<Promise<void>>();
  const stage = async (
    id: number,
    operation: { readonly signal: AbortSignal },
    name: "fetch" | "save",
    ms: number,
  ) => {
    operation.signal.throwIfAborted();
    send({ type: "begin", id, stage: name, at: at() });
    try {
      if (name === "fetch" && run.fail?.id === id) {
        await sleep(run.fail.afterMs, operation);
        throw new Error(`Product ${id} could not be fetched`);
      }
      await sleep(ms, operation);
      send({ type: "end", id, outcome: "done", at: at() });
    } catch (error) {
      if (!operation.signal.aborted) {
        send({ type: "end", id, outcome: "failed", at: at() });
        throw error;
      }
      send({ type: "stopping", id, at: at() });
      const stopped = sleep(timing.stopMs, { signal: options.lifetime }).then(
        () => send({ type: "end", id, outcome: "interrupted", at: at() }),
        () => {},
      );
      stopping.add(stopped);
      await stopped;
      throw error;
    }
  };
  const importOne = makeImportOne(
    (id, operation) => stage(id, operation, "fetch", timing.fetchMs),
    (id, operation) => stage(id, operation, "save", timing.saveMs),
  );
  const programs = { unbounded, typescript, effect };
  send({ type: "started" });
  try {
    await programs[run.implementation](productIds, importOne, {
      signal,
      concurrency: run.concurrency,
    });
    send({ type: "settled", at: at(), outcome: "completed" });
  } catch {
    const outcome = caller.signal.aborted ? "cancelled" : "failed";
    send({ type: "settled", at: at(), outcome });
  } finally {
    // Effect.runPromise can reject before interrupted imports reach their catch blocks.
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    await Promise.all(stopping);
    clearInterval(ticker);
    timer.abort();
    options.cancel.removeEventListener("abort", cancel);
    await cancelTimer;
  }
}
