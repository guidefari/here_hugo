import { Schema } from "effect";
import { BandcampUrl } from "./bandcamp-labels";
import { LabelEnrichment } from "./label-enrichment";
import { isLabelImageSource } from "./cover-source";

export const CreditSource = Schema.String.check(
  Schema.makeFilter((value) => {
    try {
      const url = new URL(value);
      return (
        value.startsWith("https://") &&
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !/\s/.test(value)
      );
    } catch {
      return false;
    }
  }),
);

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
const FactsSource = Schema.String.check(
  Schema.isPattern(
    /^https:\/\/(?:musicbrainz\.org\/label\/[0-9a-f-]{36}|www\.wikidata\.org\/entity\/Q[1-9]\d*|[a-z0-9-]+\.bandcamp\.com\/)$/,
  ),
);
export const LabelFacts = Schema.Struct({
  name: Schema.NonEmptyString,
  type: Schema.NullOr(Schema.String),
  area: Schema.NullOr(Schema.String),
  begin: Schema.NullOr(Schema.String),
  end: Schema.NullOr(Schema.String),
  links: Schema.Array(Schema.Struct({ kind: Schema.String, url: CreditSource })),
  source: FactsSource,
  image: Schema.optionalKey(
    Schema.NullOr(Schema.String.check(Schema.makeFilter(isLabelImageSource))),
  ),
});
export type LabelFacts = typeof LabelFacts.Type;
export function factsLine({ type, area, begin, end }: LabelFacts) {
  const years = begin
    ? end
      ? `${begin.slice(0, 4)} to ${end.slice(0, 4)}`
      : `since ${begin.slice(0, 4)}`
    : "";
  return [type, area, years].filter(Boolean).join(" · ");
}
export const factsSummary = (facts: LabelFacts) => factsLine(facts) || "Links found";
export const labelImagesKey = "labels:images:v1";
export const LabelImage = Schema.Struct({
  url: Schema.String.check(Schema.makeFilter(isLabelImageSource)),
  source: CreditSource,
});
export type LabelImage = typeof LabelImage.Type;
export const LabelImages = Schema.Record(Schema.String, LabelImage);
export const LabelPlays = Schema.Struct({ plays: Schema.Int, last: Schema.NullOr(Schema.Int) });
export const LabelLibrary = Schema.Struct({
  indexing: Schema.Boolean,
  facts: Schema.optionalKey(Schema.Record(Schema.String, LabelFacts)),
  images: Schema.optionalKey(LabelImages),
  plays: Schema.optionalKey(Schema.Record(Schema.String, LabelPlays)),
  enrichment: Schema.optionalKey(Schema.NullOr(LabelEnrichment)),
  items: Schema.Array(
    Schema.Struct({
      label: Schema.NonEmptyString,
      release: Schema.Union([album, BandcampUrl]),
      artist: Schema.String,
      album: Schema.String,
      title: Schema.String,
      url: Schema.Union([link, BandcampUrl]),
      image: Schema.NullOr(Schema.String),
      source: Schema.optionalKey(CreditSource),
    }),
  ),
});

export const LabelDirectoryEntry = Schema.Struct({
  key: Schema.String,
  name: Schema.NonEmptyString,
  releases: Schema.Int,
  covers: Schema.Array(Schema.String),
  roster: Schema.Array(Schema.String),
  plays: Schema.optionalKey(Schema.Int),
  about: Schema.optionalKey(Schema.String),
  image: Schema.optionalKey(LabelImage),
});
export type LabelDirectoryEntry = typeof LabelDirectoryEntry.Type;

export const LabelDirectory = Schema.Struct({
  indexing: Schema.Boolean,
  enrichment: Schema.optionalKey(Schema.NullOr(LabelEnrichment)),
  labels: Schema.Array(LabelDirectoryEntry),
});
export type LabelDirectory = typeof LabelDirectory.Type;
