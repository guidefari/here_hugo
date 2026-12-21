import { expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { metadataCatalogLayer } from "../../../packages/spotify-api/catalog-client";
import { LabelEnrichment } from "../shared/label-enrichment";
import { enrichmentStatus } from "./label-enrichment";
import { labelFacts } from "./label-facts";

const now = Date.UTC(2026, 11, 21, 12);
const mbid = "0a1b2c3d-1111-2222-3333-444455556666";
function fixture() {
  const entries = new Map<string, string>();
  const reads: Array<string> = [];
  const store = {
    get: async (key: string) => {
      reads.push(key);
      return entries.get(key) ?? null;
    },
    put: async () => {
      throw new Error("Status must not write");
    },
  };
  const send = Object.assign(
    async () => {
      throw new Error("Status must not contact providers");
    },
    { preconnect: fetch.preconnect },
  );
  return { entries, reads, layer: metadataCatalogLayer(store, send, () => now) };
}

it.effect(
  "counts visible eligible labels, keeping retry backlogs separate from genuine misses",
  () => {
    const f = fixture();
    f.entries.set(
      "catalog:limits:v1:musicbrainz",
      JSON.stringify({
        until: now + 7_200_000,
        next: now,
        failures: 2,
      }),
    );
    const facts = labelFacts({ id: mbid, name: "Found" });
    const index = {
      labels: { found: facts, private: facts },
      checked: { found: now - 1, miss: now - 1, private: now - 1 },
      retry: { retry: now + 3_600_000, oldretry: now - 1, private: now + 100 },
    };
    const items = [
      "Found",
      "FOUND",
      "Miss",
      "Retry",
      "OldRetry",
      "Pending",
      "Independent",
      "Example Ltd",
    ].map((label) => ({ label }));
    return Effect.gen(function* () {
      const status = yield* enrichmentStatus(items, index, now);
      expect(status).toEqual({
        observedAt: now,
        eligible: 5,
        processed: 4,
        sourced: 1,
        noMatch: 1,
        retrying: 2,
        pending: 1,
        nextRetryAt: now - 1,
        providers: {
          musicbrainz: { status: "cooldown", retryAt: now + 7_200_000, failures: 2 },
          wikidata: { status: "ready", failures: 0 },
        },
      });
      expect(Schema.is(LabelEnrichment)(status)).toBe(true);
      expect([...f.reads].sort()).toEqual([
        "catalog:limits:v1:musicbrainz",
        "catalog:limits:v1:wikidata:sparql",
      ]);
    }).pipe(Effect.provide(f.layer));
  },
);

it.effect("keeps sourced facts visible while a refresh awaits retry", () => {
  const f = fixture();
  return Effect.gen(function* () {
    const status = yield* enrichmentStatus(
      [{ label: "Found" }],
      {
        labels: { found: labelFacts({ id: mbid, name: "Found" }) },
        checked: { found: now - 1 },
        retry: { found: now + 1000 },
      },
      now,
    );
    expect(status).toMatchObject({
      eligible: 1,
      processed: 1,
      sourced: 1,
      noMatch: 0,
      retrying: 1,
      pending: 0,
    });
  }).pipe(Effect.provide(f.layer));
});

it.effect("reports unreadable provider state as unknown rather than ready or zero failures", () => {
  const f = fixture();
  f.entries.set("catalog:limits:v1:musicbrainz", "malformed");
  return Effect.gen(function* () {
    const status = yield* enrichmentStatus([], { labels: {}, checked: {} }, now);
    expect(status.providers.musicbrainz).toEqual({ status: "unknown" });
    expect(status.providers.wikidata).toEqual({ status: "ready", failures: 0 });
    expect(status).toMatchObject({ eligible: 0, processed: 0, pending: 0, nextRetryAt: null });
  }).pipe(Effect.provide(f.layer));
});

it("rejects negative counts and cooldowns without a retry deadline at the shared boundary", () => {
  const schema = LabelEnrichment.fields.providers.fields.musicbrainz;
  expect(Schema.is(schema)({ status: "cooldown", failures: 1 })).toBe(false);
  expect(Schema.is(schema)({ status: "ready", failures: -1 })).toBe(false);
});
