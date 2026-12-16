import { Effect, Stream } from "effect";

export const typedQueries = (emit: (line: string) => void) =>
  Stream.fromIterable([
    { after: 0, query: "e" },
    { after: 100, query: "ef" },
    { after: 100, query: "effect" },
    { after: 500, query: "effect" },
    { after: 500, query: "effect streams" },
  ]).pipe(
    Stream.mapEffect(
      Effect.fnUntraced(function* (input) {
        yield* Effect.sleep(input.after);
        emit(`typed ${input.query}`);
        return input.query;
      }),
    ),
    Stream.concat(Stream.fromEffectDrain(Effect.sleep("500 millis"))),
  );

export const searchProducts = Effect.fn("searchProducts")(function* (
  query: string,
  emit: (line: string) => void,
) {
  return yield* Effect.gen(function* () {
    emit(`request ${query}`);
    yield* Effect.sleep("2 seconds");
    emit(`response ${query}`);
    return `${query}: 3 products`;
  }).pipe(
    Effect.onInterrupt(() => Effect.sync(() => emit(`interrupted ${query}`))),
  );
});
