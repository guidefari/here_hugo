import { Effect, Schedule } from "effect";
import { get } from "./products.ts";

const program = get("/api/products").pipe(
  Effect.repeat(Schedule.spaced("3 seconds")),
);

export const run = (signal: AbortSignal) =>
  Effect.runPromise(program, { signal });
