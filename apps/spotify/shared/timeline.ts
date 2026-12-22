import { Schema } from "effect";
import { AppleRecent, ListeningPlay } from "../../../packages/spotify-api/listening";

export const Observation = Schema.Struct({
  kind: Schema.Literal("observation"),
  observedAt: Schema.Int,
  checkedAt: Schema.Int,
  reason: Schema.Literals(["baseline", "advanced", "gap", "uncertain"]),
  songs: AppleRecent.fields.songs,
});
export const Heard = Schema.Struct({
  kind: Schema.Literal("heard"),
  observedAt: Schema.Int,
  checkedAt: Schema.Int,
  uri: Schema.String,
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
  artistRefs: ListeningPlay.fields.artistRefs,
  albumRef: ListeningPlay.fields.albumRef,
});
export const TimelineEntry = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("play"), ...ListeningPlay.fields }),
  Observation,
  Heard,
]);
export const TimelinePage = Schema.Struct({
  day: Schema.String,
  zone: Schema.String,
  entries: Schema.Array(TimelineEntry),
  nextCursor: Schema.NullOr(Schema.String),
  coverageWarning: Schema.Boolean,
  artwork: Schema.Record(Schema.String, Schema.String),
});

export function shiftDay(day: string, delta: number) {
  return new Date(Date.parse(day) + delta * 86_400_000).toISOString().slice(0, 10);
}

export function validDay(day: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && shiftDay(day, 0) === day
  );
}
