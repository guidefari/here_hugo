import { Schema } from "effect";

export const HistoryTrack = Schema.Struct({
  uri: Schema.String,
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
});

export const HistoryEvent = Schema.Struct({
  at: Schema.Int,
  ms: Schema.NullOr(Schema.Int),
  flags: Schema.Int,
  track: HistoryTrack,
});

export const HistoryRank = Schema.Struct({
  key: Schema.String,
  value: Schema.Number,
  target: Schema.NullOr(Schema.String),
  credit: HistoryTrack,
});

export const HistoryQueryResponse = Schema.Struct({
  months: Schema.Array(Schema.Tuple([Schema.Int, Schema.Number])),
  plays: Schema.Int,
  ms: Schema.Number,
  measured: Schema.Int,
  skips: Schema.Int,
  artists: Schema.Int,
  ranks: Schema.Array(HistoryRank),
  totalRanks: Schema.Int,
  nextRankOffset: Schema.NullOr(Schema.Int),
  events: Schema.Array(HistoryEvent),
  totalEvents: Schema.Int,
  nextOffset: Schema.NullOr(Schema.Int),
});

export type HistoryQueryResponse = typeof HistoryQueryResponse.Type;
export type HistoryEvent = typeof HistoryEvent.Type;
export type HistoryRank = typeof HistoryRank.Type;
