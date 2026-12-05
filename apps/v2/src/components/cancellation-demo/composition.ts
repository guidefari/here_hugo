import { Effect, Exit, Schedule } from "effect";
import { sleep } from "./network";

export type TraceKind = "work" | "wait";

export type TraceEvent =
  | { readonly type: "started" }
  | { readonly type: "tick"; readonly at: number }
  | { readonly type: "begin"; readonly at: number; readonly lane: string; readonly kind: TraceKind }
  | {
      readonly type: "end";
      readonly at: number;
      readonly lane: string;
      readonly interrupted: boolean;
    }
  | { readonly type: "left"; readonly at: number }
  | {
      readonly type: "settled";
      readonly at: number;
      readonly outcome: "completed" | "cancelled" | "failed";
    };

interface Tracer {
  readonly begin: (lane: string, kind: TraceKind) => void;
  readonly end: (lane: string, interrupted: boolean) => void;
}

const work = (tracer: Tracer, lane: string, ms: number) =>
  Effect.suspend(() => {
    tracer.begin(lane, "work");
    return Effect.tryPromise({
      try: (signal) => sleep(ms, { signal }),
      catch: (cause) => cause,
    });
  }).pipe(Effect.onExit((exit) => Effect.sync(() => tracer.end(lane, Exit.hasInterrupts(exit)))));

const productMs: Record<string, number> = { "1": 2000, "2": 2600, "3": 1800 };

export const traceScenarios = {
  import: {
    lanes: ["readExport", "validateTracks", "saveTracks"],
    leaveAtMs: 2200,
    note: "Runs the Effect program live in your browser. Each stage is a timer: 1.2s, 2.4s, then 1.5s.",
    program: (tracer: Tracer) =>
      Effect.gen(function* () {
        yield* work(tracer, "readExport", 1200);
        yield* work(tracer, "validateTracks", 2400);
        yield* work(tracer, "saveTracks", 1500);
      }),
  },
  batch: {
    lanes: ["product 1", "product 2", "product 3"],
    leaveAtMs: 1200,
    note: "Runs Effect.forEach live in your browser. Simulated requests take 2.0s, 2.6s and 1.8s, two at a time.",
    program: (tracer: Tracer) =>
      Effect.forEach(
        ["1", "2", "3"],
        (id) => work(tracer, `product ${id}`, productMs[id] ?? 2000),
        { concurrency: 2, discard: true },
      ),
  },
  refresh: {
    lanes: ["products"],
    leaveAtMs: 4000,
    note: "Runs Effect.repeat live in your browser. Requests take 1s, and the 30s wait is shortened to 1.6s.",
    program: (tracer: Tracer) =>
      work(tracer, "products", 1000).pipe(
        Effect.tap(() => Effect.sync(() => tracer.begin("products", "wait"))),
        Effect.repeat(Schedule.spaced(1600)),
      ),
  },
} as const;

export type TraceScenarioId = keyof typeof traceScenarios;

export interface TraceTiming {
  readonly leadMs: number;
  readonly tickMs: number;
}

export const traceTiming: TraceTiming = { leadMs: 900, tickMs: 100 };

export async function runTrace(
  id: TraceScenarioId,
  onEvent: (event: TraceEvent) => void,
  lifetime: AbortSignal,
  timing: TraceTiming = traceTiming,
): Promise<void> {
  try {
    await sleep(timing.leadMs, { signal: lifetime });
  } catch {
    return;
  }
  const scenario = traceScenarios[id];
  const caller = new AbortController();
  const leaving = new AbortController();
  const started = performance.now();
  const at = () => Math.round(performance.now() - started);
  const emit = (event: TraceEvent) => {
    if (!lifetime.aborted) {
      onEvent(event);
    }
  };
  const ticker = setInterval(() => emit({ type: "tick", at: at() }), timing.tickMs);
  lifetime.addEventListener("abort", () => clearInterval(ticker), { once: true });
  sleep(scenario.leaveAtMs, { signal: AbortSignal.any([leaving.signal, lifetime]) }).then(
    () => {
      emit({ type: "left", at: at() });
      caller.abort();
    },
    () => {},
  );
  const tracer: Tracer = {
    begin: (lane, kind) => emit({ type: "begin", at: at(), lane, kind }),
    end: (lane, interrupted) => emit({ type: "end", at: at(), lane, interrupted }),
  };
  emit({ type: "started" });
  try {
    await Effect.runPromise(scenario.program(tracer), {
      signal: AbortSignal.any([caller.signal, lifetime]),
    });
    emit({ type: "settled", at: at(), outcome: "completed" });
  } catch {
    emit({ type: "settled", at: at(), outcome: caller.signal.aborted ? "cancelled" : "failed" });
  } finally {
    clearInterval(ticker);
    leaving.abort();
  }
}
