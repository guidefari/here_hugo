import { expect, it } from "vitest";
import { Option, Schema } from "effect";
import source from "../../apps/spotify/src/playlist-catalog.json";
import snapshot from "../../apps/spotify/src/playlist-enrichment.json";
import { Catalogue } from "../../apps/spotify/src/playlists";
import { Enrichment } from "./playlist-enrichment";
import { publicEnrichment } from "./public-enrichment";

const catalogue = Schema.decodeUnknownSync(Catalogue)(source);
const enrichment = Schema.decodeUnknownSync(Enrichment)(snapshot);
it("publishes enrichment only for the currently public IDs, never local visibility drafts", () => {
  const visible = catalogue.playlists.slice(0, 10);
  const hidden = visible.slice(0, 2).map((p) => p.id);
  const result = publicEnrichment({ ...catalogue, playlists: visible, hidden }, enrichment);
  expect(Option.isSome(result)).toBe(true);
  if (Option.isSome(result)) {
    expect(Object.keys(result.value.playlists).sort()).toEqual(
      visible
        .slice(2)
        .map((p) => p.id)
        .sort(),
    );
  }
  expect(catalogue.playlists).toHaveLength(525);
});
it("rejects a different capture or an incomplete enrichment instead of replacing published state", () => {
  expect(Option.isNone(publicEnrichment({ ...catalogue, capturedAt: "new" }, enrichment))).toBe(
    true,
  );
  expect(Option.isNone(publicEnrichment(catalogue, { ...enrichment, playlists: {} }))).toBe(true);
});
