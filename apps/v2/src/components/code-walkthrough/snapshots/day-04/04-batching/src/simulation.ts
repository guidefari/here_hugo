import { Effect, Stream } from "effect";

export const analyticsEvents = (emit: (line: string) => void) =>
  Stream.fromIterable([
    { id: 1, after: 150 },
    { id: 2, after: 150 },
    { id: 3, after: 150 },
    { id: 4, after: 300 },
    { id: 5, after: 150 },
    { id: 6, after: 1500 },
  ]).pipe(
    Stream.mapEffect(
      Effect.fnUntraced(function* (event) {
        yield* Effect.sleep(event.after);
        emit(`event ${event.id}`);
        return event.id;
      }),
    ),
    Stream.concat(
      Stream.fromEffectDrain(
        Effect.sleep("1300 millis").pipe(
          Effect.andThen(Effect.sync(() => emit("source closed"))),
        ),
      ),
    ),
  );
