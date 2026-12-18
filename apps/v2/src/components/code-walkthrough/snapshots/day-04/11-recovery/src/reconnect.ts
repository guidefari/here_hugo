import { Effect, Stream, SubscriptionRef } from "effect";
import { generate } from "./provider.ts";

export const reconnect = Effect.fnUntraced(function* (
  log: (line: string) => void,
) {
  const reply = yield* SubscriptionRef.make({ text: "", done: false });
  const watch = SubscriptionRef.changes(reply).pipe(
    Stream.filter((state) => state.text !== "" || state.done),
    Stream.takeUntil((state) => state.done),
  );
  const show = Stream.runForEach((state: { text: string }) =>
    Effect.sync(() => log(`Screen: ${state.text}`)),
  );

  yield* generate(reply, log).pipe(Effect.forkChild);
  yield* watch.pipe(Stream.take(1), show);
  log("Browser offline");
  yield* Effect.sleep("2 seconds");
  log("Reconnected to the same reply");
  yield* watch.pipe(show);
});
