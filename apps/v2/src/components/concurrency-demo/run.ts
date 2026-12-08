import { pausableClock } from "./clock";
import type { PausableClock } from "./clock";
import { importProducts as typescript } from "./typescript";
import { importProducts as unwired } from "./typescript-unwired";
import { importProducts as uncoordinated } from "./typescript-uncoordinated";
import { Effect } from "effect";
import { runImport } from "./effect-cancellation";
import { importProducts as unbounded } from "./unbounded";
import { makeImportOne } from "./product";
import { makeImportOne as makeEffectImportOne } from "./effect-product";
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

export const runPool = (
  run: PoolRun,
  emit: (event: PoolEvent) => void,
  options: {
    readonly lifetime: AbortSignal;
    readonly cancel: AbortSignal;
    readonly clock?: PausableClock;
  },
  timing: PoolTiming = poolTiming,
): Effect.Effect<void> =>
  Effect.gen(function* () {
    const clock = options.clock ?? pausableClock();
    const sleep = clock.sleep;
    const lead = yield* Effect.exit(
      Effect.tryPromise({
        try: (signal) =>
          sleep(timing.leadMs, {
            signal: AbortSignal.any([options.lifetime, signal]),
          }),
        catch: (cause) => cause,
      }),
    );
    if (lead._tag === "Failure") {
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
    const ticker = setInterval(
      () => send({ type: "tick", at: at() }),
      timing.tickMs,
    );
    const cancelTimer =
      run.cancelAt === undefined
        ? Promise.resolve()
        : sleep(run.cancelAt, {
            signal: AbortSignal.any([timer.signal, options.lifetime]),
          }).then(cancel, () => {});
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
        await stopped;
        throw error;
      }
    };
    const importOne = makeImportOne(
      (id, operation) => stage(id, operation, "fetch", timing.fetchMs),
      (id, operation) => stage(id, operation, "save", timing.saveMs),
    );
    const effectSleep = (ms: number) =>
      Effect.tryPromise({
        try: (signal) => sleep(ms, { signal }),
        catch: (cause) => new Error("Simulated wait failed", { cause }),
      });
    const effectStage = (id: number, name: "fetch" | "save", ms: number) =>
      Effect.gen(function* () {
        send({ type: "begin", id, stage: name, at: at() });
        if (name === "fetch" && run.fail?.id === id) {
          yield* effectSleep(run.fail.afterMs);
          return yield* Effect.fail(
            new Error(`Product ${id} could not be fetched`),
          );
        }
        yield* effectSleep(ms);
        send({ type: "end", id, outcome: "done", at: at() });
      }).pipe(
        Effect.tapError(() =>
          Effect.sync(() =>
            send({ type: "end", id, outcome: "failed", at: at() }),
          ),
        ),
        Effect.onInterrupt(() =>
          Effect.gen(function* () {
            send({ type: "stopping", id, at: at() });
            yield* Effect.tryPromise({
              try: () => sleep(timing.stopMs, { signal: options.lifetime }),
              catch: (cause) => cause,
            }).pipe(Effect.catch(() => Effect.void));
            send({ type: "end", id, outcome: "interrupted", at: at() });
          }),
        ),
      );
    const effectImportOne = makeEffectImportOne(
      (id) => effectStage(id, "fetch", timing.fetchMs),
      (id) => effectStage(id, "save", timing.saveMs),
    );
    const plainProgram =
      run.implementation === "unbounded" ? unbounded : typescript;
    const onCancel = Effect.callback<void>((resume) => {
      const cancelled = () => resume(Effect.void);
      if (caller.signal.aborted) {
        cancelled();
        return;
      }
      caller.signal.addEventListener("abort", cancelled, { once: true });
      return Effect.sync(() =>
        caller.signal.removeEventListener("abort", cancelled),
      );
    });
    send({ type: "started" });
    const effectProgram = Effect.suspend(() => {
      if (caller.signal.aborted) {
        return Effect.interrupt;
      }
      return runImport(
        Effect.forEach(productIds, effectImportOne, {
          concurrency: run.concurrency,
          discard: true,
        }),
        onCancel,
      );
    });
    const program =
      run.implementation === "effect"
        ? effectProgram
        : Effect.callback<void, unknown>((resume) => {
            const controller = new AbortController();
            const importOptions = {
              signal: AbortSignal.any([signal, controller.signal]),
              concurrency: run.concurrency,
            };
            const completion =
              run.implementation === "unwired"
                ? unwired(
                    productIds,
                    (id) => importOne(id, { signal: options.lifetime }),
                    importOptions,
                  )
                : run.implementation === "uncoordinated"
                  ? uncoordinated(productIds, importOne, importOptions)
                  : plainProgram(productIds, importOne, importOptions);
            completion.then(
              () => resume(Effect.void),
              (error: unknown) => resume(Effect.fail(error)),
            );
            return Effect.promise(async () => {
              controller.abort();
              await completion.catch(() => {});
            });
          });
    yield* Effect.uninterruptibleMask((restore) =>
      restore(program).pipe(
        Effect.matchCause({
          onFailure: () =>
            send({
              type: "settled",
              at: at(),
              outcome: caller.signal.aborted ? "cancelled" : "failed",
            }),
          onSuccess: () =>
            send({ type: "settled", at: at(), outcome: "completed" }),
        }),
        Effect.ensuring(
          Effect.promise(async () => {
            clearInterval(ticker);
            timer.abort();
            options.cancel.removeEventListener("abort", cancel);
            await cancelTimer;
          }),
        ),
      ),
    );
  });
