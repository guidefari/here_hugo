import { demo } from "./demo.ts";

const signal = new AbortController().signal;
console.log("Browser loses its connection");
await demo("reconnect", console.log, signal);
console.log("\nProvider fails during generation");
await demo("retry", console.log, signal);
