import { Effect } from "effect";
import { readExport, validateTracks, saveTracks } from "./import-steps.ts";

const program = Effect.gen(function* () {
  const tracks = yield* readExport;
  const validated = yield* validateTracks(tracks);
  yield* saveTracks(validated);
});

export const run = (signal: AbortSignal) =>
  Effect.runPromise(program, { signal });
