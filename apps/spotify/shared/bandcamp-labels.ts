import { Schema } from "effect";

export const BandcampUrl = Schema.String.check(
  Schema.isPattern(
    /^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.bandcamp\.com\/(?:album|track)\/[a-zA-Z0-9_%.-]+$/,
  ),
);
const fields = {
  url: BandcampUrl,
  title: Schema.NonEmptyString,
  artist: Schema.NonEmptyString,
  image: Schema.NullOr(Schema.String),
  source: Schema.String.check(Schema.isPattern(/^https:\/\/[^\s]+$/)),
  quote: Schema.NonEmptyString,
  checked: Schema.Int,
};
const Row = Schema.Union([
  Schema.Struct({ ...fields, status: Schema.Literal("label"), label: Schema.NonEmptyString }),
  Schema.Struct({
    ...fields,
    status: Schema.Literals(["self-released", "no-label", "unknown"]),
    label: Schema.Null,
  }),
]);
export const BandcampEvidence = Schema.Struct({ rows: Schema.Array(Row) });
