import { Effect, Stream } from "effect";
import { Unavailable } from "./providers.ts";
import type { Provider } from "./providers.ts";

export const reply = (
  primary: Provider,
  backup: Provider,
  signal: AbortSignal,
) =>
  Stream.suspend(() => {
    let started = false;
    const read = (provider: Provider) =>
      Stream.fromAsyncIterable(provider(signal), (error) => error);

    return read(primary).pipe(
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
      Stream.orElseIfEmpty(() =>
        signal.aborted ? Stream.empty : read(backup),
      ),
    );
  });
