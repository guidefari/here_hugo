import { Schema } from "effect";

export const atlasYears = Array.from({ length: 9 }, (_, i) => String(2018 + i));
export const liveFrom = Date.UTC(2026, 11, 13);
export const playThresholdMs = 30_000;
export const countsAsPlay = (ms: number | null) => ms === null || ms >= playThresholdMs;
export const Atlas = Schema.Struct({
  tracks: Schema.Array(Schema.Tuple([Schema.String, Schema.String, Schema.String, Schema.String])),
  rows: Schema.Array(Schema.Tuple([Schema.Int, Schema.Int, Schema.NullOr(Schema.Int), Schema.Int])),
  next: Schema.optionalKey(Schema.NullOr(Schema.String)),
});
export type Atlas = typeof Atlas.Type;
export const decodeAtlas = Schema.decodeUnknownSync(Atlas);
