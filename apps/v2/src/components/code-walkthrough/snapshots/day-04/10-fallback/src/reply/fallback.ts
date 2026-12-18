import { Effect, Stream } from "effect";
import { Unavailable } from "../providers.ts";

export const withFallback = <E>(
  primary: Stream.Stream<string, E>,
  backup: Stream.Stream<string, E>,
  signal: AbortSignal,
) =>
  Stream.suspend(() => {
    let started = false;
    return primary.pipe(
      Stream.filter((text) => text.length > 0),
      Stream.onFirst(() =>
        Effect.sync(() => {
          started = true;
        }),
      ),
      Stream.catchIf(
        (error) => !started && !signal.aborted && error instanceof Unavailable,
        () => Stream.empty,
      ),
      Stream.orElseIfEmpty(() => (signal.aborted ? Stream.empty : backup)),
    );
  });
