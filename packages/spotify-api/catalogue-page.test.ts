import { expect, it } from "vitest";
import { Schema } from "effect";
import { Catalogue } from "../../apps/spotify/src/playlists";
import source from "../../apps/spotify/src/playlist-catalog.json";
import { cataloguePage } from "./catalogue-page";

const catalogue = Schema.decodeUnknownSync(Catalogue)(source);
it("pages all 525 entries without duplicates or omissions", () => {
  const seen = new Set<string>();
  const params = new URLSearchParams({ limit: "48" });
  for (let i = 0; i < 20; i++) {
    const result = cataloguePage(catalogue, params);
    expect(result.status).toBe(200);
    expect(result.data?.playlists.length).toBeLessThanOrEqual(48);
    for (const p of result.data?.playlists ?? []) {
      expect(seen.has(p.id)).toBe(false);
      seen.add(p.id);
    }
    if (!result.data?.nextCursor) {
      break;
    }
    params.set("cursor", result.data.nextCursor);
  }
  expect(seen.size).toBe(525);
});
it("rejects oversized pages and mismatched or stale cursors", () => {
  expect(cataloguePage(catalogue, new URLSearchParams({ limit: "1000" })).status).toBe(400);
  const first = cataloguePage(catalogue, new URLSearchParams());
  const params = new URLSearchParams({ cursor: first.data?.nextCursor ?? "" });
  expect(cataloguePage({ ...catalogue, revision: 2 }, params).status).toBe(409);
  params.set("genre", "jazz");
  expect(cataloguePage(catalogue, params).status).toBe(409);
  expect(cataloguePage(catalogue, new URLSearchParams({ cursor: "garbage" })).status).toBe(400);
});
it("removes hidden playlists before filtering, counts and featuring", () => {
  const hidden = catalogue.playlists.slice(0, 10).map((p) => p.id);
  hidden.push("5vhNkJdvdPCs7GhLZDJ7R5");
  const result = cataloguePage({ ...catalogue, hidden }, new URLSearchParams());
  expect(result.data?.total).toBe(514);
  expect(result.data?.playlists.some((p) => hidden.includes(p.id))).toBe(false);
  expect(hidden.includes(result.data?.featured?.id ?? "")).toBe(false);
  expect(result.data).not.toHaveProperty("hidden");
  expect(result.data).not.toHaveProperty("token");
});
