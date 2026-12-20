import { Effect, Stream, SubscriptionRef } from "effect";
import { generate } from "./provider.ts";

export const makeReply = Effect.fnUntraced(function* (
  log: (line: string) => void,
) {
  const serverScope = yield* Effect.scope;
  const reply = yield* SubscriptionRef.make({ text: "", done: false });

  const start = yield* Effect.cached(
    generate(reply, log).pipe(Effect.forkIn(serverScope), Effect.asVoid),
  );

  const watch = SubscriptionRef.changes(reply).pipe(
    Stream.filter((state) => state.text !== "" || state.done),
    Stream.takeUntil((state) => state.done),
    Stream.map((state) => state.text),
  );

  return { start, watch };
});
