import { make as effect } from "./effect";
import { make as fetchOnly } from "./fetch-only";
import { simulatedNetwork, sleep } from "./network";
import type { Network } from "./network";
import { make as original } from "./original";
import { make as typescript } from "./typescript";

type GetWithRetry = (url: string, signal?: AbortSignal) => Promise<Response>;

export const examples = {
  original,
  "fetch-only": fetchOnly,
  typescript,
  effect,
} satisfies Record<string, (network: Network) => GetWithRetry>;

export type ExampleId = keyof typeof examples;
export type LeaveDuring = "request" | "wait";

export interface Timing {
  readonly leadMs: number;
  readonly requestMs: number;
  readonly leaveAfterMs: number;
  readonly tickMs: number;
}

export const teachingTiming: Timing = {
  leadMs: 400,
  requestMs: 1800,
  leaveAfterMs: 1200,
  tickMs: 100,
};

export type ScenarioEvent =
  | { readonly type: "started" }
  | { readonly type: "tick"; readonly at: number }
  | { readonly type: "request"; readonly at: number; readonly attempt: number }
  | {
      readonly type: "response";
      readonly at: number;
      readonly attempt: number;
      readonly status: number;
    }
  | { readonly type: "aborted"; readonly at: number; readonly attempt: number }
  | { readonly type: "left"; readonly at: number }
  | {
      readonly type: "settled";
      readonly at: number;
      readonly outcome: "completed" | "cancelled" | "failed";
    };

export async function runScenario(
  {
    example,
    leave,
  }: { readonly example: ExampleId; readonly leave: LeaveDuring },
  onEvent: (event: ScenarioEvent) => void,
  lifetime: AbortSignal,
  timing: Timing = teachingTiming,
): Promise<void> {
  try {
    await sleep(timing.leadMs, { signal: lifetime });
  } catch {
    return;
  }
  const caller = new AbortController();
  const started = performance.now();
  const at = () => Math.round(performance.now() - started);
  const emit = (event: ScenarioEvent) => {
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
  let leaving = false;
  const leaveSoon = () => {
    if (leaving) {
      return;
    }
    leaving = true;
    sleep(timing.leaveAfterMs, { signal: lifetime }).then(
      () => {
        emit({ type: "left", at: at() });
        caller.abort();
      },
      () => {},
    );
  };
  const network = simulatedNetwork(
    lifetime,
    (event) => {
      emit({ ...event, at: at() });
      if (leave === "request" && event.type === "request") {
        leaveSoon();
      }
      if (
        leave === "wait" &&
        event.type === "response" &&
        event.status >= 500
      ) {
        leaveSoon();
      }
    },
    { requestMs: timing.requestMs },
  );
  const getWithRetry = examples[example](network);
  emit({ type: "started" });
  try {
    await getWithRetry(
      "/api/products/1",
      AbortSignal.any([caller.signal, lifetime]),
    );
    emit({ type: "settled", at: at(), outcome: "completed" });
  } catch {
    emit({
      type: "settled",
      at: at(),
      outcome: caller.signal.aborted ? "cancelled" : "failed",
    });
  } finally {
    clearInterval(ticker);
  }
}
