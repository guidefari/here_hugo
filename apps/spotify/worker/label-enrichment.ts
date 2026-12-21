import { Effect } from "effect";
import { MetadataCatalog } from "../../../packages/spotify-api/catalog-client";
import type { LabelEnrichment, EnrichmentProvider } from "../shared/label-enrichment";
import { labelKey } from "../shared/labels";
import { canEnrichLabel } from "./label-facts";
import type { FactsIndex } from "./label-facts";

export const enrichmentStatus = Effect.fn("Labels.enrichmentStatus")(function* (
  items: ReadonlyArray<{ readonly label: string }>,
  index: FactsIndex,
  now: number,
) {
  const client = yield* MetadataCatalog;
  const provider = Effect.fn("Labels.enrichmentProvider")(function* (url: string) {
    return yield* client.limit(url).pipe(
      Effect.match({
        onSuccess: (state): EnrichmentProvider =>
          state.until > now
            ? { status: "cooldown", failures: state.failures, retryAt: state.until }
            : { status: "ready", failures: state.failures },
        onFailure: (): EnrichmentProvider => ({ status: "unknown" }),
      }),
    );
  });
  const [musicbrainz, wikidata] = yield* Effect.all(
    [
      provider("https://musicbrainz.org/ws/2/release/"),
      provider("https://query.wikidata.org/sparql"),
    ],
    { concurrency: 2 },
  );
  const keys = new Set(
    items.flatMap((item) => (canEnrichLabel(item.label) ? [labelKey(item.label)] : [])),
  );
  let sourced = 0;
  let noMatch = 0;
  let retrying = 0;
  let pending = 0;
  let nextRetryAt: number | null = null;
  for (const key of keys) {
    const facts = index.labels[key];
    const checked = index.checked[key] !== undefined;
    const retry = index.retry?.[key] ?? 0;
    if (facts) {
      sourced++;
    }
    if (retry > 0) {
      retrying++;
      nextRetryAt = Math.min(nextRetryAt ?? retry, retry);
    } else if (checked && !facts) {
      noMatch++;
    }
    if (!facts && !checked && !retry) {
      pending++;
    }
  }
  return {
    observedAt: now,
    eligible: keys.size,
    processed: keys.size - pending,
    sourced,
    noMatch,
    retrying,
    pending,
    nextRetryAt,
    providers: { musicbrainz, wikidata },
  } satisfies LabelEnrichment;
});
