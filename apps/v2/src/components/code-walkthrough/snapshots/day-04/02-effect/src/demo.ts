import { consume } from "./consume.ts";
import { scriptedResponse } from "./script.ts";
import type { Mode } from "./script.ts";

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
  log(`${mode}: request opened`);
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
  log(`outcome: ${JSON.stringify(outcome)}`);
}
