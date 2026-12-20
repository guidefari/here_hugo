import { consume } from "./consume.ts";
import { showReads } from "./framing.ts";
import { showEvents } from "./show-events.ts";
import { pressStop, result, scenarios } from "./demo.ts";
import { serve } from "./server.ts";
import type { Mode } from "./script.ts";

const modes: readonly Mode[] = ["success", "stop", "disconnect"];
console.log("Streaming chat: when should the app show an error?");
const preview = new AbortController();
console.log("HTTP reads → complete events");
await showReads(console.log, preview.signal, 100);
console.log("Complete events → chat");
await showEvents(console.log, preview.signal, 100);
for (const mode of modes) {
  if (mode !== modes[0]) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  console.log(`\n${scenarios[mode]}`);
  const started = performance.now();
  const log = (line: string) =>
    console.log(
      `[${((performance.now() - started) / 1000).toFixed(2)}s] ${line}`,
    );
  const server = await serve(mode, log);
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const outcome = await consume(
      (signal) => fetch(server.url, { signal }),
      (answer) => {
        log(`answer: ${JSON.stringify(answer)}`);
        if (mode === "stop") {
          timer = pressStop(controller, log);
        }
      },
      controller.signal,
    );
    log(result(outcome));
  } finally {
    clearTimeout(timer);
    await server.close();
  }
}
