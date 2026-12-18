import { Match } from "effect";
import { consume } from "./consume.ts";
import type { Outcome } from "./consume.ts";
import { scriptedResponse } from "./script.ts";
import type { Mode } from "./script.ts";

export const scenarios = {
  success: "1. The provider sends a completion event",
  stop: "2. The provider goes silent with the connection open",
  disconnect: "3. The connection closes before completion",
};

export const result = Match.type<Outcome>().pipe(
  Match.discriminatorsExhaustive("status")({
    completed: () => "Completed: the full reply is ready.",
    stopped: ({ answer }) => `Stopped: keep "${answer}" without an error.`,
    failed: ({ answer, message }) =>
      `Failed: keep "${answer}" and show an error: ${message}`,
  }),
);

export function pressStop(
  controller: AbortController,
  log: (line: string) => void,
) {
  log("Waiting for the next chunk…");
  return setTimeout(() => {
    log("user presses Stop");
    controller.abort();
  }, 1500);
}

export async function demo(
  mode: Mode,
  emit: (line: string) => void,
  signal: AbortSignal,
): Promise<void> {
  const started = performance.now();
  const log = (line: string) =>
    emit(`[${((performance.now() - started) / 1000).toFixed(2)}s] ${line}`);
  const stop = new AbortController();
  const lifetime = AbortSignal.any([signal, stop.signal]);
  log(scenarios[mode]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const outcome = await consume(
    async (requestSignal) =>
      scriptedResponse(mode, requestSignal, () => log("response body closed")),
    (answer) => {
      log(`answer: ${JSON.stringify(answer)}`);
      if (mode === "stop") {
        timer = pressStop(stop, log);
      }
    },
    lifetime,
  ).finally(() => clearTimeout(timer));
  log(result(outcome));
}
