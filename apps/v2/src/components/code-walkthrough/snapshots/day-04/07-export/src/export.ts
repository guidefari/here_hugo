import { Context, type Effect, Schema, Stream } from "effect";
import { decodeUtf8 } from "./utf8.ts";

const Row = Schema.Struct({ id: Schema.Number, name: Schema.String });
const decodeRow = Schema.decodeUnknownEffect(Schema.fromJsonString(Row));

export const Products = Context.Service<{
  readonly save: (row: typeof Row.Type) => Effect.Effect<number>;
}>("catalog/Products");

export const importRows = (bytes: Stream.Stream<Uint8Array>) =>
  bytes.pipe(
    decodeUtf8,
    Stream.splitLines,
    Stream.filter((line) => line.length > 0),
    Stream.mapEffect((line) => decodeRow(line)),
    Stream.mapEffect((row) => Products.use(({ save }) => save(row)), {
      concurrency: 2,
    }),
  );
