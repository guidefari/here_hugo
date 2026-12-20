import { Effect, Layer, Option, Sink, Stream } from "effect";
import { Unavailable as ProviderUnavailable } from "./providers.ts";
import type { Provider } from "./providers.ts";
import { ReplyFailed, Unavailable } from "./reply/errors.ts";
import { Providers } from "./reply/fallback.ts";

const failure = (cause: unknown) =>
  new ReplyFailed({
    message: cause instanceof Error ? cause.message : "Provider failed",
  });

export const openReply = Effect.fn("Providers.openReply")(function* (
  source: Stream.Stream<string, unknown>,
) {
  const [first, rest] = yield* source.pipe(
    Stream.filter((text) => text.length > 0),
    Stream.peel(Sink.head<string>()),
    Effect.mapError((cause) =>
      cause instanceof ProviderUnavailable
        ? new Unavailable({ message: cause.message })
        : failure(cause),
    ),
  );
  if (Option.isNone(first)) {
    return yield* new Unavailable({ message: "Provider returned no text" });
  }
  return rest.pipe(Stream.mapError(failure), Stream.prepend([first.value]));
});

const read = (provider: Provider, signal: AbortSignal) =>
  Stream.unwrap(
    Effect.gen(function* () {
      if (signal.aborted) return yield* Effect.interrupt;
      const source = yield* Effect.try({
        try: () => provider(signal),
        catch: (cause) => cause,
      });
      return Stream.fromAsyncIterable(source, (cause) => cause);
    }),
  );

export const providersLayer = (
  providers: Record<"primary" | "backup", Provider>,
  signal: AbortSignal,
) =>
  Layer.succeed(Providers, {
    openReply: (model) => openReply(read(providers[model], signal)),
  });
