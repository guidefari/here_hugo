import { Effect, Exit, Schedule } from "effect";
import { importWithSession } from "../code-walkthrough/snapshots/day-03/13-effect-cleanup/src/import-with-session";
import { Session } from "../code-walkthrough/snapshots/day-03/13-effect-cleanup/src/session";
import { createImportSimulation } from "../code-walkthrough/snapshots/day-03/13-effect-cleanup/simulation/session";
import { importWithSession as importWithNativeSession } from "../code-walkthrough/snapshots/day-03/14-typescript-cleanup/src/import-with-session";
import { createImportSimulation as createNativeImportSimulation } from "../code-walkthrough/snapshots/day-03/14-typescript-cleanup/simulation/session";
import { sleep } from "./network";
import { loadProductPage } from "../code-walkthrough/snapshots/day-03/21-named-loads/src/product-page/load-product-page";
import { RequestProgress } from "../code-walkthrough/snapshots/day-03/21-named-loads/simulation/page-services";
import { importProducts } from "../code-walkthrough/snapshots/day-03/23-shared-limit/src/per-import";
import { makeImporter } from "../code-walkthrough/snapshots/day-03/23-shared-limit/src/shared-limit";
import { runImports } from "../code-walkthrough/snapshots/day-03/23-shared-limit/simulation/users";
import {
  RequestProgress as ProductProgress,
  alice,
  bob,
} from "../code-walkthrough/snapshots/day-03/23-shared-limit/simulation/api";

export type TraceKind = "work" | "wait";

export type TraceEvent =
  | { readonly type: "started" }
  | { readonly type: "tick"; readonly at: number }
  | { readonly type: "failed"; readonly at: number; readonly lane: string }
  | {
      readonly type: "begin";
      readonly at: number;
      readonly lane: string;
      readonly kind: TraceKind;
    }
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
  readonly failed: (lane: string) => void;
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
  }).pipe(
    Effect.onExit((exit) =>
      Effect.sync(() => tracer.end(lane, Exit.hasInterrupts(exit))),
    ),
  );

const productIds = ["1", "2", "3"] as const;
const productMs = { "1": 4000, "2": 5000, "3": 3500 } satisfies Record<
  (typeof productIds)[number],
  number
>;

const productPage = (id: number) => ({
  lanes: ["product", "stock", "reviews"],
  leaveAtMs: null,
  scaleMs: 3600,
  note: "",
  program: (tracer: Tracer) =>
    loadProductPage(id).pipe(
      Effect.provideService(RequestProgress, (lane, status) => {
        if (status === "loading") {
          tracer.begin(lane, "work");
        } else if (status === "failed") {
          tracer.failed(lane);
        } else {
          tracer.end(lane, status === "interrupted");
        }
      }),
    ),
});

const simultaneousImports = (program: Effect.Effect<void>) => ({
  lanes: [...alice, ...bob].map(String),
  leaveAtMs: null,
  scaleMs: 5250,
  note: "",
  program: (tracer: Tracer) =>
    program.pipe(
      Effect.provideService(ProductProgress, (id, status) => {
        const lane = String(id);
        if (status === "queued" || status === "fetching") {
          tracer.begin(lane, status === "queued" ? "wait" : "work");
        } else {
          tracer.end(lane, status === "cancelled");
        }
      }),
    ),
});

export const traceScenarios = {
  "page-success": productPage(42),
  "page-failure": productPage(7),
  "imports-local": simultaneousImports(runImports(importProducts)),
  "imports-shared": simultaneousImports(
    Effect.flatMap(makeImporter, runImports),
  ),
  import: {
    lanes: ["readExport", "validateTracks", "saveTracks"],
    leaveAtMs: 5000,
    scaleMs: 9000,
    note: "Runs the Effect program live in your browser. Each stage is a timer: 2.5s, 4s, then 3s.",
    program: (tracer: Tracer) =>
      Effect.gen(function* () {
        yield* work(tracer, "readExport", 2500);
        yield* work(tracer, "validateTracks", 4000);
        yield* work(tracer, "saveTracks", 3000);
      }),
  },
  batch: {
    lanes: ["product 1", "product 2", "product 3"],
    leaveAtMs: 2500,
    scaleMs: 6000,
    note: "Runs Effect.forEach live in your browser. Simulated requests take 4s, 5s and 3.5s, two at a time.",
    program: (tracer: Tracer) =>
      Effect.forEach(
        productIds,
        (id) => work(tracer, `product ${id}`, productMs[id]),
        {
          concurrency: 2,
          discard: true,
        },
      ),
  },
  refresh: {
    lanes: ["products"],
    leaveAtMs: 8500,
    scaleMs: 11_000,
    note: "Runs Effect.repeat live in your browser. Each simulated request takes 2s.",
    program: (tracer: Tracer) =>
      work(tracer, "products", 2000).pipe(
        Effect.tap(() => Effect.sync(() => tracer.begin("products", "wait"))),
        Effect.repeat(Schedule.spaced("3 seconds")),
      ),
  },
  cleanup: {
    lanes: ["importing", "close session"],
    leaveAtMs: 1200,
    scaleMs: 3000,
    note: "Cancels at 1.2s. The simulated session takes 1s to close.",
    program: (tracer: Tracer) => {
      const simulation = createImportSimulation((event) => {
        if (event.type === "begin") {
          tracer.begin(event.lane, "work");
        }
        if (event.type === "end") {
          tracer.end(event.lane, event.interrupted);
        }
      });
      return importWithSession.pipe(Effect.provideService(Session, simulation));
    },
  },
  "cleanup-typescript": {
    lanes: ["importing", "close session"],
    leaveAtMs: 1200,
    scaleMs: 3000,
    note: "Cancels at 1.2s. The simulated session takes 1s to close.",
    program: (tracer: Tracer) =>
      Effect.callback<void, unknown>((resume) => {
        const controller = new AbortController();
        const simulation = createNativeImportSimulation((event) => {
          if (event.type === "begin") {
            tracer.begin(event.lane, "work");
          }
          if (event.type === "end") {
            tracer.end(event.lane, event.interrupted);
          }
        });
        const completion = importWithNativeSession(
          simulation,
          controller.signal,
        );
        completion.then(
          () => resume(Effect.void),
          (error: unknown) => resume(Effect.fail(error)),
        );
        return Effect.promise(async () => {
          controller.abort();
          await completion.catch(() => {});
        });
      }),
  },
} as const;

export type TraceScenarioId = keyof typeof traceScenarios;

export interface TraceTiming {
  readonly leadMs: number;
  readonly tickMs: number;
}

export const traceTiming: TraceTiming = { leadMs: 400, tickMs: 100 };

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
  const ticker = setInterval(
    () => emit({ type: "tick", at: at() }),
    timing.tickMs,
  );
  lifetime.addEventListener("abort", () => clearInterval(ticker), {
    once: true,
  });
  if (scenario.leaveAtMs !== null) {
    sleep(scenario.leaveAtMs, {
      signal: AbortSignal.any([leaving.signal, lifetime]),
    }).then(
      () => {
        emit({ type: "left", at: at() });
        caller.abort();
      },
      () => {},
    );
  }
  const tracer: Tracer = {
    failed: (lane) => emit({ type: "failed", at: at(), lane }),
    begin: (lane, kind) => emit({ type: "begin", at: at(), lane, kind }),
    end: (lane, interrupted) =>
      emit({ type: "end", at: at(), lane, interrupted }),
  };
  emit({ type: "started" });
  try {
    await Effect.runPromise(scenario.program(tracer), {
      signal: AbortSignal.any([caller.signal, lifetime]),
    });
    emit({ type: "settled", at: at(), outcome: "completed" });
  } catch {
    emit({
      type: "settled",
      at: at(),
      outcome: caller.signal.aborted ? "cancelled" : "failed",
    });
  } finally {
    clearInterval(ticker);
    leaving.abort();
  }
}
