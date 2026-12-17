import { expect, it } from "vitest";
import { Schema } from "effect";
import source from "../../apps/spotify/src/playlist-catalog.json";
import { Catalogue, CataloguePage, genreIds } from "../../apps/spotify/src/playlists";
import {
  Enrichment,
  Sound,
  canonicalSound,
  curatorSounds,
  mergeSounds,
} from "./playlist-enrichment";
import { applyEnrichment } from "./apply-enrichment";
import { cataloguePage } from "./catalogue-page";
import snapshot from "../../apps/spotify/src/playlist-enrichment.json";
import { terms, taxonomyVersion } from "../../apps/spotify/src/music-taxonomy";

const catalogue = Schema.decodeUnknownSync(Catalogue)(source);
const sound = Schema.decodeUnknownSync(Sound)({
  id: "microfunk",
  label: "Microfunk",
  support: 3,
  basis: "artist-associated",
  scope: "contains",
  sources: ["https://musicbrainz.org/artist/example"],
});
const first = catalogue.playlists[0];
if (!first) {
  throw new Error("Catalogue fixture is empty");
}
const enrichment = Schema.decodeUnknownSync(Enrichment)({
  taxonomyVersion: 2,
  sourceCapturedAt: catalogue.capturedAt,
  version: 1,
  generatedAt: "2026-12-16T10:00:00Z",
  attribution: "Wikidata contributors",
  license: "https://creativecommons.org/publicdomain/zero/1.0/",
  playlists: {
    [first.id]: {
      sounds: [sound],
      observedTracks: 6,
      matchedSamples: 3,
      status: "tagged",
      nextAction: "review-associations",
    },
  },
});

it("normalizes provider styles into the existing sound taxonomy", () => {
  expect(canonicalSound("intelligent dance music")).toEqual({ id: "idm", label: "IDM" });
  expect(canonicalSound("hip hop music")).toEqual({ id: "hip-hop", label: "Hip-hop" });
  expect(canonicalSound("not a musical genre")).toBeNull();
  expect(curatorSounds("Microfunk selections").map((s) => s.id)).toEqual(["microfunk"]);
  expect(curatorSounds("Housekeeping and jazzercise")).toEqual([]);
});
it("merges evidence without counting the same source twice", () => {
  const result = mergeSounds([sound, sound]);
  expect(result[0]?.sources).toEqual(sound.sources);
  expect(result[0]?.support).toBe(6);
});
it("rejects unsafe evidence and attribution URLs", () => {
  expect(() =>
    Schema.decodeUnknownSync(Sound)({ ...sound, sources: ["javascript:alert(1)"] }),
  ).toThrow();
  expect(() =>
    Schema.decodeUnknownSync(Enrichment)({ ...enrichment, license: "javascript:alert(1)" }),
  ).toThrow();
});
it("adds sounds without replacing legacy genres or visibility choices", () => {
  const base = { ...catalogue, hidden: [first.id], revision: 5 };
  const updated = applyEnrichment(base, enrichment);
  expect(updated.hidden).toEqual(base.hidden);
  expect(updated.revision).toBe(5);
  expect(updated.playlists[0]?.genre).toBe(first.genre);
  expect(updated.playlists[0]?.sounds).toEqual([sound]);
  expect(catalogue.playlists[0]?.sounds).toBeUndefined();
  const publicPage = cataloguePage(updated, new URLSearchParams({ genre: "microfunk" }));
  expect(publicPage.data?.matched).toBe(0);
  expect(publicPage.data?.genres).not.toHaveProperty("microfunk");
});
it("filters hierarchical sounds and counts playlists once per facet", () => {
  const updated = applyEnrichment(catalogue, enrichment);
  const playlist = updated.playlists[0];
  if (!playlist) {
    throw new Error("Enriched fixture is empty");
  }
  for (const genre of ["microfunk", "minimal-dnb", "drum-and-bass", "bass"]) {
    expect(genreIds(playlist).has(genre)).toBe(true);
    const result = cataloguePage(updated, new URLSearchParams({ genre }));
    expect(result.data?.playlists.some((p) => p.id === first.id)).toBe(true);
    expect(result.data?.genres[genre]).toBe(result.data?.matched);
    expect(() => Schema.decodeUnknownSync(CataloguePage)(result.data)).not.toThrow();
  }
});
it("invalidates pagination when genre evidence changes", () => {
  const page = cataloguePage(catalogue, new URLSearchParams());
  const params = new URLSearchParams({ cursor: page.data?.nextCursor ?? "" });
  expect(cataloguePage(applyEnrichment(catalogue, enrichment), params).status).toBe(409);
});
it("does not apply evidence from a different catalogue snapshot", () => {
  expect(applyEnrichment(catalogue, { ...enrichment, sourceCapturedAt: "older" })).toBe(catalogue);
});
it("accounts for every catalogue ID with bounded evidence and a concrete recovery action", () => {
  const data = Schema.decodeUnknownSync(Enrichment)(snapshot);
  expect(Object.keys(data.playlists).sort()).toEqual(catalogue.playlists.map((p) => p.id).sort());
  expect(data.sourceCapturedAt).toBe(catalogue.capturedAt);
  expect(data.taxonomyVersion).toBe(taxonomyVersion);
  for (const playlist of catalogue.playlists) {
    const entry = data.playlists[playlist.id];
    expect(entry?.status).toBe(playlist.tracks === 0 ? "empty" : "tagged");
    expect(Boolean(entry?.sounds.length)).toBe(playlist.tracks > 0);
  }
  const ids = new Set(terms.filter((t) => t.facet === "sound").map((t) => t.id));
  for (const entry of Object.values(data.playlists)) {
    expect(entry.matchedSamples).toBeLessThanOrEqual(entry.observedTracks);
    expect(entry.sounds.length).toBeLessThanOrEqual(12);
    for (const sound of entry.sounds) {
      expect(ids.has(sound.id)).toBe(true);
      expect(sound.support).toBeLessThanOrEqual(entry.observedTracks);
      if (sound.basis !== "curator-declared") {
        expect(sound.scope).toBe("contains");
        expect(sound.sources.length).toBeGreaterThan(0);
        expect(sound.support).toBeGreaterThan(0);
      }
    }
    if (entry.status === "provider-retry") {
      expect(entry.nextAction).toBe("resolve-provider");
    }
    if (entry.status === "empty") {
      expect(entry.nextAction).toBe("empty-playlist");
    }
  }
});
