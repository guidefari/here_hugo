import { pausableClock } from "./clock";
import type { PausableClock } from "./clock";
import { importProducts as typescript } from "./typescript";
import { importProducts as finishCurrent } from "./typescript-unwired";
import { importProducts as uncoordinated } from "./typescript-uncoordinated";
import { Effect } from "effect";
import { runImport } from "./effect-cancellation";
import { importProducts as unbounded } from "./unbounded";
import { makeImportOne } from "./product";
import { makeImportOne as makeEffectImportOne } from "./effect-product";
import { productIds } from "../code-walkthrough/pool-state";
import type { PoolEvent, PoolRun } from "../code-walkthrough/pool-state";
import { poolTiming } from "./timing";

export { poolTiming };
export type PoolTiming = typeof poolTiming;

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
        send({ type: "end", id, outcome: "interrupted", at: at() });
        throw error;
      }
    };
    const importOne = makeImportOne(
      (id, operation) => stage(id, operation, "fetch", timing.fetchMs(id)),
      (id, operation) => stage(id, operation, "save", timing.saveMs),
    );
    const effectSleep = (ms: number) =>
      Effect.tryPromise({
        try: (signal) =>
          sleep(ms, { signal: AbortSignal.any([signal, options.lifetime]) }),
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
          Effect.sync(() => {
            send({ type: "stopping", id, at: at() });
            send({ type: "end", id, outcome: "interrupted", at: at() });
          }),
        ),
      );
    const effectImportOne = makeEffectImportOne(
      (id) => effectStage(id, "fetch", timing.fetchMs(id)),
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
    const effectProgram = Effect.suspend(
      (): Effect.Effect<void, Error | ReadonlyArray<Error>> => {
        if (caller.signal.aborted) {
          return Effect.interrupt;
        }
        const importProduct =
          run.cancelPolicy === "finish-current"
            ? (id: number) => Effect.uninterruptible(effectImportOne(id))
            : effectImportOne;
        const options = {
          concurrency: run.concurrency,
          discard: true,
        } as const;
        if (run.fail?.policy === "continue") {
          return runImport(
            Effect.validate(productIds, importProduct, options),
            onCancel,
          );
        }
        return runImport(
          Effect.forEach(productIds, importProduct, options),
          onCancel,
        );
      },
    );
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
              run.cancelPolicy === "finish-current"
                ? finishCurrent(
                    productIds,
                    (id) => importOne(id, { signal: options.lifetime }),
                    importOptions,
                  )
                : run.fail?.policy === "continue"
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
