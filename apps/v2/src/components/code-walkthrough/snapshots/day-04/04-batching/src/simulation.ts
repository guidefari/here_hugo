import { Effect, Stream } from "effect";

export const deltas = (emit: (line: string) => void) =>
  Stream.fromIterable([
    { text: "On", after: 150 },
    { text: " weekdays", after: 150 },
    { text: ",", after: 150 },
    { text: " the café", after: 300 },
    { text: " closes", after: 150 },
    { text: " at 6 pm.", after: 1500 },
  ]).pipe(
    Stream.mapEffect(
      Effect.fnUntraced(function* (event) {
        yield* Effect.sleep(event.after);
        emit(`delta: ${event.text.trim()}`);
        return event.text;
      }),
    ),
    Stream.concat(
      Stream.fromEffectDrain(Effect.sync(() => emit("source closed"))),
    ),
  );
