import { Effect, Stream } from "effect";
import type { Provider } from "./providers.ts";
import { withFallback } from "./reply/fallback.ts";

export const reply = (
  primary: Provider,
  backup: Provider,
  signal: AbortSignal,
) => {
  const read = (provider: Provider) =>
    Stream.suspend(() => {
      if (signal.aborted) return Stream.fromEffect(Effect.interrupt);
      return Stream.fromAsyncIterable(provider(signal), (error) => error);
    });
  return withFallback(read(primary), read(backup));
};
