import { demo } from "./demo.ts";

for (const implementation of ["typescript", "effect"] as const) {
  console.log(implementation);
  await demo(implementation, console.log, new AbortController().signal);
}
