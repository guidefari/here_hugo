import { readFile } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { afterAll, expect, it } from "vitest";
import { recording } from "./recording";
import { recordingIndex } from "./evidence";
import { directory, directoryKey } from "./recording-directory";
import { archiveBuilder } from "./recording-archive";
import { liveFrom } from "../shared/atlas";
import { visibleListening } from "../../../packages/spotify-api/listening";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "music",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "main.js",
          modules: { "main.js": { type: "esm", contents: "export default {}" } },
        },
        env: { HISTORY: { type: "d1", id: "history" } },
      },
    },
  ],
});
afterAll(() => runtime.dispose());
const db = await runtime.getD1Database("HISTORY");
const sql = await readFile(
  new URL(
    "../../../packages/spotify-api/history-migrations/20261218053551_calm_dark_beast/migration.sql",
    import.meta.url,
  ),
  "utf8",
);
for (const statement of sql.split("--> statement-breakpoint")) {
  await db.prepare(statement).run();
}
await db.prepare("INSERT INTO history_sync(source,account_id) VALUES('spotify','owner')").run();
const id = "a".repeat(22),
  uri = `spotify:track:${id}`;
const shared = {
  title: "Song",
  artist: "Artist",
  album: "Record",
  durationMs: 180_000,
  isrc: "USQE92100257",
};
const spotify = [{ ...shared, trackId: id, savedAt: 1 }];
const apple = { ...shared, image: null, url: "https://music.apple.com/za/song/123", savedAt: null };
const playlist = (key: string) => ({
  id: key,
  url: `https://open.spotify.com/playlist/${key}`,
  title: key,
  description: "",
  owner: "private",
  tracks: 1,
  artwork: null,
  own: true,
});
const excluded = "b".repeat(22);
for (const owner of ["owner", "other"]) {
  await db
    .prepare("INSERT INTO listening_plays VALUES(?,?,?,'Song','Artist','Record',?)")
    .bind(owner, liveFrom, uri, liveFrom)
    .run();
}
function fixture() {
  const archive = archiveBuilder();
  archive.year({
    tracks: [
      [uri, "Song", "Artist", "Record"],
      [uri, "Song", "Artist", "Private"],
    ],
    rows: [
      [1, 0, 90_000, 0],
      [2, 0, 4000, 0],
      [3, 1, 95_000, 0],
    ],
  });
  archive.playlist(id, id);
  archive.playlist(id, excluded);
  const entries = new Map(
    Array.from(archive.build(), ([key, value]) => [key, JSON.stringify(value)]),
  );
  entries.set(
    directoryKey,
    JSON.stringify(directory(spotify, [apple], recordingIndex(spotify, [apple]))),
  );
  entries.set(
    "catalogue:public",
    JSON.stringify({
      model: "test",
      capturedAt: "today",
      playlists: [playlist(id), playlist(excluded)],
      hidden: [excluded],
    }),
  );
  const hide = (tracks: Array<string>) =>
    entries.set(
      "listening:hidden",
      JSON.stringify({
        ...visibleListening,
        albums: [{ artist: "Artist", album: "Private" }],
        tracks,
      }),
    );
  hide([]);
  const read = (key: string) =>
    recording(
      new Request(`https://test/api/listening/recording?id=${key}`),
      db,
      { get: async (k) => entries.get(k) ?? null, put: async () => {} },
      liveFrom + 100,
    );
  return { entries, hide, read };
}
it("returns the same visible plays and measured thresholds from both provider IDs", async () => {
  const { read } = fixture();
  const response = await read(id);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const result: unknown = await response.json();
  expect(result).toEqual(await (await read("apple:123")).json());
  expect(result).toMatchObject({
    plays: 3,
    measured: 2,
    measuredMs: 94_000,
    qualified: 1,
    first: 1,
    last: liveFrom,
    months: [
      { month: "2026-12", plays: 1 },
      { month: "1970-01", plays: 2 },
    ],
    playlists: [{ title: id }],
  });
  expect(JSON.stringify(result)).not.toMatch(/isrc|durationMs|savedAt|private|other|bbbbbb/i);
});
it("excludes either provider and its statistics when hidden and fails closed on invalid visibility", async () => {
  const { read, entries, hide } = fixture();
  hide([uri]);
  expect((await read(id)).status).toBe(404);
  expect(await (await read("apple:123")).json()).toMatchObject({
    plays: 0,
    qualified: null,
    playlists: null,
  });
  hide(["apple:song:123"]);
  expect((await read("apple:123")).status).toBe(404);
  expect(JSON.stringify(await (await read(id)).json())).not.toContain("music.apple.com");
  entries.set("listening:hidden", "invalid");
  expect((await read(id)).status).toBe(503);
  expect((await read("invalid")).status).toBe(400);
});
it("rejects ambiguous Apple identities and metadata-only matches", () => {
  for (const songs of [[apple, { ...apple, isrc: "USQE92100258" }], [{ ...apple, isrc: null }]]) {
    expect(directory(spotify, songs, recordingIndex(spotify, songs)).groups).toEqual([]);
  }
});
