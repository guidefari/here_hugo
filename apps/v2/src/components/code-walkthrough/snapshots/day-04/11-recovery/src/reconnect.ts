import { Context, Effect, Stream } from "effect";
import type { ReplyFailed } from "./failure.ts";

export const Replies = Context.Service<{
  readonly start: Effect.Effect<void, ReplyFailed>;
  readonly watch: Stream.Stream<string, ReplyFailed>;
}>("chat/Replies");

export const reconnect = Effect.fn("reconnect")(function* (
  log: (line: string) => void,
) {
  const { start, watch } = yield* Replies;
  const show = Stream.runForEach((text: string) =>
    Effect.sync(() => log(`Screen: ${text}`)),
  );
  yield* start;
  yield* watch.pipe(Stream.take(1), show);
  log("Browser offline");
  yield* Effect.sleep("2 seconds");
  log("Reconnected to the same reply");
  yield* watch.pipe(show);
});
