import { Schema } from "effect";

const Edition = Schema.Struct({
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
  label: Schema.optionalKey(Schema.NonEmptyString),
  url: Schema.String.check(
    Schema.isPattern(
      /^https:\/\/(?:open\.spotify\.com\/track\/[a-zA-Z0-9]{22}|music\.apple\.com\/[a-z]{2}\/song\/[1-9]\d*)$/,
    ),
  ),
});
const optionalCount = Schema.NullOr(Schema.Int);
export const RecordingPage = Schema.Struct({
  title: Schema.String,
  artist: Schema.String,
  image: Schema.NullOr(Schema.String),
  editions: Schema.Array(Edition),
  plays: Schema.Int,
  first: optionalCount,
  last: optionalCount,
  months: Schema.Array(Schema.Struct({ month: Schema.String, plays: Schema.Int })),
  measuredMs: optionalCount,
  measured: optionalCount,
  qualified: optionalCount,
  playlists: Schema.NullOr(
    Schema.Array(Schema.Struct({ title: Schema.String, url: Schema.String })),
  ),
});
