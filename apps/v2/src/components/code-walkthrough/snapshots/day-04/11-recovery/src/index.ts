import { Effect } from "effect";
import { reconnect } from "./client.ts";
import { demo } from "./demo.ts";
import { makeHandler } from "./requests.ts";
import { serve } from "./server.ts";

const signal = new AbortController().signal;
console.log("Browser loses its connection");
await Effect.runPromise(
  Effect.scoped(
    Effect.gen(function* () {
      const handle = yield* makeHandler(console.log);
      const server = yield* Effect.acquireRelease(
        Effect.promise(() => serve(handle)),
        (server) => Effect.promise(server.close),
      );
      yield* reconnect(server.request, console.log);
    }),
  ),
);
console.log("\nProvider fails during generation");
await demo("retry", console.log, signal);
