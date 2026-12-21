import { Schema } from "effect";

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
const Timestamp = Schema.Int.check(
  Schema.isGreaterThanOrEqualTo(0),
  Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER),
);
export const EnrichmentProvider = Schema.Union([
  Schema.Struct({ status: Schema.Literal("ready"), failures: Count }),
  Schema.Struct({
    status: Schema.Literal("cooldown"),
    failures: Count,
    retryAt: Timestamp,
  }),
  Schema.Struct({ status: Schema.Literal("unknown") }),
]);
export type EnrichmentProvider = typeof EnrichmentProvider.Type;

export const LabelEnrichment = Schema.Struct({
  observedAt: Timestamp,
  eligible: Count,
  processed: Count,
  sourced: Count,
  noMatch: Count,
  retrying: Count,
  pending: Count,
  nextRetryAt: Schema.NullOr(Timestamp),
  providers: Schema.Struct({
    musicbrainz: EnrichmentProvider,
    wikidata: EnrichmentProvider,
  }),
});
export type LabelEnrichment = typeof LabelEnrichment.Type;
