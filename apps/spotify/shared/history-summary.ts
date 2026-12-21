import { Schema } from "effect";

export const HistorySummary = Schema.Struct({
  through: Schema.Int,
  months: Schema.Array(Schema.Tuple([Schema.Int, Schema.Int, Schema.Number])),
  plays: Schema.Int,
  ms: Schema.Number,
  measured: Schema.Int,
  skips: Schema.Int,
  artists: Schema.Int,
});
export type HistorySummary = typeof HistorySummary.Type;
