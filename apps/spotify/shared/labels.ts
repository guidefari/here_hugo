import { Schema } from "effect";

export const labelKey = (name: string) =>
  name.normalize("NFC").trim().replaceAll(/\s+/g, " ").toLowerCase();
const album = Schema.String.check(
  Schema.isPattern(
    /^https:\/\/(?:open\.spotify\.com\/album\/[a-zA-Z0-9]{22}|music\.apple\.com\/[a-z]{2}\/album\/[1-9]\d*)$/,
  ),
);
const link = Schema.String.check(
  Schema.isPattern(
    /^https:\/\/(?:open\.spotify\.com\/track\/[a-zA-Z0-9]{22}|music\.apple\.com\/[a-z]{2}\/(?:song|album)\/[1-9]\d*)$/,
  ),
);
export const LabelLibrary = Schema.Struct({
  indexing: Schema.Boolean,
  items: Schema.Array(
    Schema.Struct({
      label: Schema.NonEmptyString,
      release: album,
      artist: Schema.String,
      album: Schema.String,
      title: Schema.String,
      url: link,
      image: Schema.NullOr(Schema.String),
    }),
  ),
});
