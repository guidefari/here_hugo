import { Effect, Schema, Stream } from "effect";
import { responseChunks, saveRow } from "./simulation.ts";

const Row = Schema.Struct({ id: Schema.Number, name: Schema.String });
const decodeRow = Schema.decodeUnknownEffect(Schema.fromJsonString(Row));

export const importExport = (emit: (line: string) => void) =>
  responseChunks(emit).pipe(
    Stream.decodeText(),
    Stream.splitLines,
    Stream.filter((line) => line.length > 0),
    Stream.mapEffect((line) => decodeRow(line)),
    Stream.mapEffect((row) => saveRow(row, emit), { concurrency: 2 }),
    Stream.runForEach((id) => Effect.sync(() => emit(`imported ${id}`))),
  );
