import { consume } from "./consume.ts";
import type { Outcome } from "./consume.ts";
import { scriptedResponse } from "./script.ts";
import type { Mode } from "./script.ts";

export const scenarios = {
  success: "1. The provider sends a completion event",
  stop: "2. The user presses Stop mid-reply",
  disconnect: "3. The connection closes before completion",
};

export function result(outcome: Outcome) {
  switch (outcome.status) {
    case "completed":
      return "Completed: the full reply is ready.";
    case "stopped":
      return `Stopped: keep "${outcome.answer}" without an error.`;
    case "failed":
      return `Failed: keep "${outcome.answer}" and show an error: ${outcome.message}`;
  }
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
  const outcome = await consume(
    async (requestSignal) =>
      scriptedResponse(mode, requestSignal, () => log("response body closed")),
    (answer) => {
      log(`answer: ${JSON.stringify(answer)}`);
      if (mode === "stop") {
        log("user presses Stop");
        stop.abort();
      }
    },
    lifetime,
  );
  log(result(outcome));
}
