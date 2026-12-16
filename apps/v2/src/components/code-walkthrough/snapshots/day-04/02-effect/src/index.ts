import { consume } from "./consume.ts";
import { serve } from "./server.ts";
import type { Mode } from "./script.ts";

const modes: readonly Mode[] = ["success", "stop", "disconnect"];
for (const mode of modes) {
  const started = performance.now();
  const log = (line: string) =>
    console.log(
      `[${((performance.now() - started) / 1000).toFixed(2)}s] ${mode}: ${line}`,
    );
  const server = await serve(mode, log);
  const controller = new AbortController();
  try {
    log("request opened");
    const outcome = await consume(
      (signal) => fetch(server.url, { signal }),
      (answer) => {
        log(`answer: ${JSON.stringify(answer)}`);
        if (mode === "stop") {
          log("user presses Stop");
          controller.abort();
        }
      },
      controller.signal,
    );
    log(`outcome: ${JSON.stringify(outcome)}`);
  } finally {
    await server.close();
    log("server closed");
  }
}
