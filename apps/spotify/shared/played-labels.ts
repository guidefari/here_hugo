import { Schema } from "effect";

export const playedLabelsKey = "bandcamp:played-labels:v1";

export const PlayedLabels = Schema.Struct({
  releases: Schema.Record(
    Schema.String,
    Schema.Struct({
      label: Schema.NullOr(Schema.NonEmptyString),
      title: Schema.String,
      artist: Schema.String,
      album: Schema.String,
      url: Schema.String,
      checked: Schema.Int,
    }),
  ),
});
