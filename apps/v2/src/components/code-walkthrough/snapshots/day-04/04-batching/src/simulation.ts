import { Effect, Layer, Ref, Stream } from "effect";
import { ReplyStore } from "./batch.ts";

export const memory = (emit: (line: string) => void) =>
  Layer.effect(
    ReplyStore,
    Effect.gen(function* () {
      const reply = yield* Ref.make("");
      return ReplyStore.of({
        latest: Ref.get(reply),
        savePartial: (answer) =>
          Ref.set(reply, answer).pipe(
            Effect.tap(() => Effect.sync(() => emit(`saved: ${answer}`))),
          ),
      });
    }),
  );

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
