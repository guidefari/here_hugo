import { demo } from "./demo.ts";

const started = performance.now();
await demo(
  (line) =>
    console.log(
      `[${((performance.now() - started) / 1000).toFixed(2)}s] ${line}`,
    ),
  new AbortController().signal,
);
