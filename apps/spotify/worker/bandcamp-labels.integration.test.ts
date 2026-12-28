import { readFile } from "node:fs/promises";
import { Schema } from "effect";
import { Miniflare } from "miniflare";
import { afterAll, beforeAll, expect, it } from "vitest";
import { visibleListening } from "../../../packages/spotify-api/listening";
import { LabelLibrary } from "../shared/labels";
import { bandcampLabelsKey } from "./bandcamp-labels";
import { labelLibrary } from "./record-labels";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "bandcamp-labels",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "main.js",
          modules: { "main.js": { type: "esm", contents: "export default {}" } },
        },
        env: { HISTORY: { type: "d1", id: "bandcamp-labels" } },
      },
    },
  ],
});
const db = await runtime.getD1Database("HISTORY");
afterAll(() => runtime.dispose());
const album = "https://imprint.bandcamp.com/album/record";
const track = "https://artist.bandcamp.com/track/song";
const other = "https://other.bandcamp.com/album/private";
const missing = "https://absent.bandcamp.com/album/missing";
const wrongService = "https://elsewhere.bandcamp.com/album/not-bandcamp";
const evidence = (url: string) => ({
  url,
  title: "Private evidence title",
  artist: "Private evidence artist",
  image: "https://untrusted.example/private.jpg",
  status: "label",
  label: "Verified Imprint",
  source: "https://evidence.example/private",
  quote: "Private research quote",
  checked: 1,
});
beforeAll(async () => {
  for (const folder of [
    "20261218053551_calm_dark_beast",
    "20261227132905_play_duration",
    "20261218093406_saved_music_library",
  ]) {
    const sql = await readFile(
      new URL(
        `../../../packages/spotify-api/history-migrations/${folder}/migration.sql`,
        import.meta.url,
      ),
      "utf8",
    );
    for (const statement of sql.split("--> statement-breakpoint").filter((s) => s.trim())) {
      await db.prepare(statement).run();
    }
  }
  await db.prepare("INSERT INTO history_sync(source,account_id) VALUES('spotify','owner')").run();
  for (const [account, service, kind, url, title] of [
    ["owner", "bandcamp", "album", album, "Library album"],
    ["owner", "bandcamp", "track", track, "Library track"],
    ["other", "bandcamp", "album", other, "Other account"],
    ["owner", "apple_music", "album", wrongService, "Wrong service"],
    ["owner", "bandcamp", "track", `${track}?private=1`, "Not exact"],
  ]) {
    await db
      .prepare("INSERT INTO library_entries VALUES(?,?,?,?,?,?,?,?)")
      .bind(account, service, kind, url, title, "Library artist", "Library record", url)
      .run();
  }
});

function fixture() {
  const entries = new Map([
    [
      bandcampLabelsKey,
      JSON.stringify({ rows: [album, track, other, missing, wrongService].map(evidence) }),
    ],
    ["spotify:likes:v1", '{"tracks":[]}'],
    ["apple:library:v1:track", '{"checked":1,"items":[]}'],
    ["apple:library:v1:album", '{"checked":1,"items":[]}'],
  ]);
  const store = {
    get: async (key: string) => entries.get(key) ?? null,
    put: async (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  const page = () =>
    labelLibrary(new Request("https://music.test/api/listening/labels"), store, db);
  const data = async () => {
    const response = await page();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    return Schema.decodeUnknownSync(LabelLibrary)(await response.json());
  };
  return { entries, store, page, data };
}

it("intersects exact owner Bandcamp URLs and projects only library metadata and verified labels", async () => {
  const { data } = fixture();
  const result = await data();
  expect(result.indexing).toBe(false);
  expect(result.items).toEqual(
    [album, track].map((url, i) => ({
      url,
      release: url,
      title: i === 0 ? "Library album" : "Library track",
      artist: "Library artist",
      album: "Library record",
      label: "Verified Imprint",
      image: null,
      source: "https://evidence.example/private",
    })),
  );
  expect(JSON.stringify(result)).not.toMatch(/Private|untrusted\.example/);
});

it("removes hidden links, artists and albums using library metadata, failing closed on corrupt visibility", async () => {
  const { entries, data, page } = fixture();
  for (const hidden of [
    { ...visibleListening, tracks: [album, track] },
    { ...visibleListening, artists: ["Library artist"] },
    { ...visibleListening, albums: [{ artist: "Library artist", album: "Library record" }] },
  ]) {
    entries.set("listening:hidden", JSON.stringify(hidden));
    expect((await data()).items).toEqual([]);
  }
  entries.set("listening:hidden", "malformed");
  expect((await page()).status).toBe(503);
});

it("does not promote unknown, self-released or no-label credits", async () => {
  const { entries, data } = fixture();
  for (const status of ["unknown", "self-released", "no-label"]) {
    entries.set(
      bandcampLabelsKey,
      JSON.stringify({
        rows: [{ ...evidence(album), status, label: null }],
      }),
    );
    expect((await data()).items).toEqual([]);
  }
});

it("rejects corrupt evidence and unsafe URLs without exposing partial results", async () => {
  const { entries, page } = fixture();
  for (const raw of [
    "malformed",
    JSON.stringify({ rows: [{ ...evidence(album), checked: 1.5 }] }),
    JSON.stringify({ rows: [{ ...evidence(album), status: "verified" }] }),
    JSON.stringify({ rows: [{ ...evidence(album), label: null }] }),
    JSON.stringify({ rows: [{ ...evidence(album), status: "unknown" }] }),
    JSON.stringify({ rows: [evidence(album), evidence(album)] }),
    ...["https://", "https://user:password@source.test/page", "javascript:alert(1)"].map((source) =>
      JSON.stringify({ rows: [{ ...evidence(album), source }] }),
    ),
    ...[
      "https://bandcamp.com/album/record",
      "https://imprint.bandcamp.com.evil.test/album/record",
      "https://imprint.bandcamp.com/artist/person",
      `${album}?private=1`,
    ].map((url) => JSON.stringify({ rows: [evidence(album), evidence(url)] })),
  ]) {
    entries.set(bandcampLabelsKey, raw);
    expect((await page()).status).toBe(503);
  }
});

it("preserves the existing endpoint when evidence is absent and requires D1 when present", async () => {
  const { entries, store } = fixture();
  const request = new Request("https://music.test/api/listening/labels");
  expect((await labelLibrary(request, store)).status).toBe(503);
  entries.delete(bandcampLabelsKey);
  const response = await labelLibrary(request, store, undefined, 1000);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    indexing: false,
    items: [],
    images: {},
    enrichment: {
      observedAt: 1000,
      eligible: 0,
      processed: 0,
      sourced: 0,
      noMatch: 0,
      retrying: 0,
      pending: 0,
      nextRetryAt: null,
      providers: {
        musicbrainz: { status: "ready", failures: 0 },
        wikidata: { status: "ready", failures: 0 },
      },
    },
  });
});
