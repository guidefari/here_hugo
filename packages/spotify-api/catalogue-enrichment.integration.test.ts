import { expect, it } from "vitest";
import { Schema } from "effect";
import worker from "../../apps/spotify/worker/index";
import source from "../../apps/spotify/src/playlist-catalog.json";
import enrichment from "../../apps/spotify/src/playlist-enrichment.json";
import { CataloguePage } from "../../apps/spotify/src/playlists";

function store(overlay: string | null, unavailable = false) {
  const reads: Array<string> = [];
  return {
    reads,
    async get(key: string) {
      reads.push(key);
      if (key === "catalogue:public") {
        return JSON.stringify(source);
      }
      if (key === "catalogue:enrichment") {
        if (unavailable) {
          throw new Error("Fixture overlay unavailable");
        }
        return overlay;
      }
      throw new Error("Unexpected store read");
    },
    async put() {
      throw new Error("Public reads must not mutate the store");
    },
  };
}
it("serves enriched public pages through the Worker request boundary without reading credentials", async () => {
  const current = store(JSON.stringify(enrichment));
  const response = await worker.fetch(new Request("https://music.example/api/playlists"), {
    CURRENT: current,
    ASSETS: { fetch: async () => new Response(null, { status: 404 }) },
  });
  expect(response.status).toBe(200);
  const page = Schema.decodeUnknownSync(CataloguePage)(await response.json());
  expect(page.playlists).toHaveLength(48);
  expect(page.enrichmentVersion).toBe(enrichment.generatedAt);
  expect(page.attribution).toBe(enrichment.attribution);
  expect(page.license).toBe(enrichment.license);
  expect(page.playlists.some((p) => p.sounds?.length)).toBe(true);
  expect(current.reads).toEqual(["catalogue:public", "catalogue:enrichment"]);
});
it("keeps the catalogue available for absent, malformed, mismatched or unavailable overlays", async () => {
  const overlays = [
    { value: null, unavailable: false },
    { value: "invalid json", unavailable: false },
    { value: JSON.stringify({ ...enrichment, sourceCapturedAt: "old" }), unavailable: false },
    { value: null, unavailable: true },
  ];
  for (const overlay of overlays) {
    const response = await worker.fetch(new Request("https://music.example/api/playlists"), {
      CURRENT: store(overlay.value, overlay.unavailable),
      ASSETS: { fetch: async () => new Response(null, { status: 404 }) },
    });
    expect(response.status).toBe(200);
    const page = Schema.decodeUnknownSync(CataloguePage)(await response.json());
    expect(page.enrichmentVersion).toBeUndefined();
    expect(page.playlists.every((p) => p.sounds === undefined)).toBe(true);
  }
});
