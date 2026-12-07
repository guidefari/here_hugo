import { Effect } from "effect";
import type { Duration } from "effect";
import { log } from "./simulate.ts";

export interface Track {
  readonly id: string;
}

const stage = <A>(name: string, duration: Duration.Input, result: A) =>
  Effect.sync(() => log(`${name}: started`)).pipe(
    Effect.andThen(Effect.sleep(duration)),
    Effect.andThen(Effect.sync(() => log(`${name}: finished`))),
    Effect.as(result),
    Effect.onInterrupt(() => Effect.sync(() => log(`${name}: interrupted`))),
  );

const tracks: ReadonlyArray<Track> = [{ id: "track-1" }, { id: "track-2" }];

export const readExport: Effect.Effect<ReadonlyArray<Track>, Error> = stage(
  "readExport",
  "500 millis",
  tracks,
);
export const validateTracks = (
  input: ReadonlyArray<Track>,
): Effect.Effect<ReadonlyArray<Track>, Error> =>
  stage("validateTracks", "2 seconds", input);
export const saveTracks = (
  input: ReadonlyArray<Track>,
): Effect.Effect<void, Error> =>
  stage(`saveTracks (${input.length} tracks)`, "500 millis", undefined);
