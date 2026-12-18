import { Effect, Stream, SubscriptionRef } from "effect";

export const generate = Effect.fnUntraced(function* (
  reply: SubscriptionRef.SubscriptionRef<{ text: string; done: boolean }>,
  log: (line: string) => void,
) {
  log("Server: started generation");
  yield* Effect.sleep("900 millis");
  yield* SubscriptionRef.set(reply, { text: "On weekdays,", done: false });
  yield* Effect.sleep("1 second");
  log("Server: saved more text");
  yield* SubscriptionRef.set(reply, {
    text: "On weekdays, the café closes",
    done: false,
  });
  yield* Effect.sleep("2500 millis");
  yield* SubscriptionRef.set(reply, {
    text: "On weekdays, the café closes at 6 pm.",
    done: true,
  });
});

export const firstAttempt = Stream.make(
  "On weekdays,",
  " the café closes",
).pipe(
  Stream.tap(() => Effect.sleep("900 millis")),
  Stream.concat(Stream.fail("Provider disconnected")),
);

export const secondAttempt = Stream.make(
  "The café closes",
  " at 6 pm on weekdays.",
).pipe(Stream.tap(() => Effect.sleep("900 millis")));
