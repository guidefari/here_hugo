import { Effect, Sink, Stream } from "effect";
import { Unavailable } from "../providers.ts";

export const withFallback = <E>(
  primary: Stream.Stream<string, E>,
  backup: Stream.Stream<string, E>,
) =>
  primary.pipe(
    Stream.filter((text) => text.length > 0),
    Stream.peel(Sink.take<string>(1)),
    Effect.map(([first, rest]) =>
      first.length === 0 ? backup : Stream.prepend(rest, first),
    ),
    Effect.catchIf(
      (error) => error instanceof Unavailable,
      () => Effect.succeed(backup),
    ),
    Stream.unwrap,
  );
