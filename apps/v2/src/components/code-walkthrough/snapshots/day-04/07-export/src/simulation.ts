import { Effect, Stream } from "effect";

export const responseChunks = (emit: (line: string) => void) => {
  const text =
    Array.from({ length: 8 }, (_, index) =>
      JSON.stringify({ id: index + 1, name: `Café ${index + 1}` }),
    ).join("\n") + "\n";
  const bytes = new TextEncoder().encode(text);
  const chunks = Array.from(
    { length: Math.ceil(bytes.length / 23) },
    (_, index) => bytes.slice(index * 23, (index + 1) * 23),
  );
  return Stream.fromIterable(chunks).pipe(
    Stream.mapEffect(
      Effect.fnUntraced(function* (chunk) {
        yield* Effect.sleep("100 millis");
        emit(`read ${chunk.length} bytes`);
        return chunk;
      }),
    ),
    Stream.ensuring(Effect.sync(() => emit("response released"))),
  );
};

export const saveRow = Effect.fn("saveRow")(function* (
  row: { readonly id: number; readonly name: string },
  emit: (line: string) => void,
) {
  emit(`saving ${row.id}: ${row.name}`);
  yield* Effect.sleep("500 millis");
  return row.id;
});
