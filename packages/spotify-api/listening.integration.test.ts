import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { Effect, Schema } from "effect";
import { Miniflare } from "miniflare";
import { readFile } from "node:fs/promises";
import { readListening } from "./listening-d1";
import {
  ListeningCursor,
  ListeningPage,
  hiddenListeningTrack,
  listeningLink,
  visibleListening,
} from "./listening";
import { listening } from "../../apps/spotify/worker/listening";
import worker from "../../apps/spotify/worker";
import type { Store } from "./token-store";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "listening",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: {
            "index.js": {
              type: "esm",
              contents: "export default { fetch() { return new Response('ok'); } }",
            },
          },
        },
        env: { HISTORY: { type: "d1", id: "listening-test" } },
      },
    },
  ],
});
const database = await runtime.getD1Database("HISTORY");
const now = Date.parse("2026-12-18T12:00:00Z");
const uri = (index: number) => `spotify:track:${String(index).padStart(22, "0")}`;
const current: Store = { get: async () => null, put: async () => {} };
const read = (cursor: typeof ListeningCursor.Type | null = null) =>
  readListening(database, { now, days: "30", cursor, hidden: visibleListening }).pipe(
    Effect.runPromise,
  );
const request = (params = "", method = "GET", store = current) =>
  listening(
    new Request(`https://music.example/api/listening${params}`, { method }),
    database,
    store,
    now,
  );

beforeAll(async () => {
  const migration = await readFile(
    new URL("./history-migrations/20261218053551_calm_dark_beast/migration.sql", import.meta.url),
    "utf8",
  );
  for (const statement of migration.split("--> statement-breakpoint").filter((s) => s.trim())) {
    await database.prepare(statement).run();
  }
  await database
    .prepare(
      await readFile(
        new URL("./history-migrations/20261227132905_play_duration/migration.sql", import.meta.url),
        "utf8",
      ),
    )
    .run();
});
beforeEach(async () => {
  await database.batch([
    database.prepare("DELETE FROM listening_plays"),
    database.prepare("DELETE FROM history_sync"),
    database
      .prepare(
        "INSERT INTO history_sync (source, account_id, last_success_at) VALUES ('spotify', 'owner-private-id', ?)",
      )
      .bind(now),
  ]);
});
afterAll(() => runtime.dispose());

async function seed(count: number, account = "owner-private-id", age = 0) {
  await database.batch(
    Array.from({ length: count }, (_, index) =>
      database
        .prepare(`INSERT INTO listening_plays
      (account_id, played_at, uri, title, artist, album, collected_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .bind(
          account,
          now - age - Math.floor(index / 2) * 60_000,
          uri(index % 8),
          `Track ${index % 8}`,
          `Artist ${index % 2}`,
          "Same album title",
          now,
        ),
    ),
  );
}

it("projects only public fields, isolates the verified account, and counts repeated plays", async () => {
  await seed(70);
  await seed(4, "unrelated-account");
  const page = await read();
  expect(page.summary).toMatchObject({ plays: 70, tracks: 8, artists: 2, albums: 2 });
  expect(page.recent).toHaveLength(30);
  expect(page.artists.map((entry) => entry.plays)).toEqual([35, 35]);
  expect(page.albums).toHaveLength(2);
  expect(page.tracks.reduce((count, entry) => count + entry.plays, 0)).toBe(70);
  expect(page.health.lastSuccessAt).toBe(now);
  const serialized = JSON.stringify(page);
  for (const field of [
    "owner-private-id",
    "unrelated-account",
    "accountId",
    "collectedAt",
    "lease",
    "token",
  ]) {
    expect(serialized).not.toContain(field);
  }
});

it("pages across equal timestamps without duplicates and keeps a fixed time window", async () => {
  await seed(70);
  const first = await read();
  expect(first.nextCursor).not.toBeNull();
  const cursor = Schema.decodeUnknownSync(Schema.fromJsonString(ListeningCursor))(first.nextCursor);
  await seed(1, "new-account");
  const second = await readListening(database, {
    days: "30",
    cursor,
    now: now + 300_000,
    hidden: visibleListening,
  }).pipe(Effect.runPromise);
  const third = await read(
    Schema.decodeUnknownSync(Schema.fromJsonString(ListeningCursor))(second.nextCursor),
  );
  const all = [...first.recent, ...second.recent, ...third.recent];
  expect(all).toHaveLength(70);
  expect(new Set(all.map((p) => `${p.playedAt}:${p.uri}`)).size).toBe(70);
  expect(second.until).toBe(first.until);
  expect(third.nextCursor).toBeNull();
});

it("ranks an album once when some songs credit guests", async () => {
  await seed(8);
  await database
    .prepare("UPDATE listening_plays SET artist = artist || ', Guest' WHERE uri = ?")
    .bind(uri(0))
    .run();
  const page = await read();
  expect(page.summary).toMatchObject({ artists: 2, albums: 2 });
  expect(page.albums.map(({ detail, plays }) => [detail, plays])).toEqual([
    ["Artist 0", 4],
    ["Artist 1", 4],
  ]);
});

it("returns accurate empty and exact-boundary pages", async () => {
  expect((await read()).summary.plays).toBe(0);
  expect((await read()).nextCursor).toBeNull();
  await seed(30);
  const page = await read();
  expect(page.recent).toHaveLength(30);
  expect(page.nextCursor).toBeNull();
});

it("applies track, artist and album removals to every public projection without deleting history", async () => {
  await seed(70);
  for (const hidden of [
    { ...visibleListening, tracks: [uri(0)] },
    { ...visibleListening, artists: ["Artist 0"] },
    { ...visibleListening, albums: [{ artist: "Artist 0", album: "Same album title" }] },
  ]) {
    const store: Store = { ...current, get: async () => JSON.stringify(hidden) };
    const response = await request("", "GET", store);
    expect(response.status).toBe(200);
    const page = Schema.decodeUnknownSync(ListeningPage)(await response.json());
    expect(page.summary.plays).toBeLessThan(70);
    expect(page.recent.every((p) => !hidden.tracks.includes(p.uri))).toBe(true);
    expect(page.tracks.every((p) => !hidden.tracks.includes(p.uri ?? ""))).toBe(true);
    expect(page.artists.reduce((total, p) => total + p.plays, 0)).toBe(page.summary.plays);
    expect(page.albums.reduce((total, p) => total + p.plays, 0)).toBe(page.summary.plays);
    expect(page.tracks.reduce((total, p) => total + p.plays, 0)).toBe(page.summary.plays);
    if (hidden.artists.length || hidden.albums.length) {
      expect(page.recent.every((p) => p.artist === "Artist 1")).toBe(true);
    }
  }
  expect((await read()).summary.plays).toBe(70);
});

it("rejects invalid ranges, cursors and writes; fails closed on unavailable visibility or storage", async () => {
  for (const params of [
    "?days=all",
    "?days=1",
    "?cursor=nope",
    `?cursor=${encodeURIComponent(JSON.stringify({ at: now + 1, until: now, uri: uri(1) }))}`,
    `?cursor=${encodeURIComponent(JSON.stringify({ at: now, until: now + 1, uri: uri(1) }))}`,
  ]) {
    expect((await request(params)).status).toBe(400);
  }
  expect((await request("", "POST")).status).toBe(405);
  expect((await request("", "GET", { ...current, get: async () => "invalid-json" })).status).toBe(
    503,
  );
  expect(
    (
      await request("", "GET", {
        ...current,
        get: async () => {
          throw new Error("private failure");
        },
      })
    ).status,
  ).toBe(503);
  expect(
    (await listening(new Request("https://music.example/api/listening"), undefined, current, now))
      .status,
  ).toBe(503);
  const response = await request();
  expect(response.headers.get("Cache-Control")).toBe("no-store");
});

it("limits ranges to observed plays inside the requested window", async () => {
  await seed(4);
  await seed(2, "owner-private-id", 8 * 86_400_000);
  const page = Schema.decodeUnknownSync(ListeningPage)(await (await request("?days=7")).json());
  expect(page.summary.plays).toBe(4);
  expect((await read()).summary.plays).toBe(6);
});

it("uses the account and time primary key for chronological range access", async () => {
  await seed(70);
  const plan = await database
    .prepare(`EXPLAIN QUERY PLAN SELECT played_at, uri, title
    FROM listening_plays WHERE account_id = (SELECT account_id FROM history_sync WHERE source = 'spotify')
    AND played_at >= ? AND played_at <= ? ORDER BY played_at DESC, uri DESC LIMIT 31`)
    .bind(now - 30 * 86_400_000, now)
    .all();
  const details = Schema.decodeUnknownSync(Schema.Array(Schema.Struct({ detail: Schema.String })))(
    plan.results,
  );
  expect(
    details.some((row) =>
      /SEARCH listening_plays USING INDEX.*account_id=.*played_at/.test(row.detail),
    ),
  ).toBe(true);
  expect(details.every((row) => !row.detail.includes("TEMP B-TREE"))).toBe(true);
});

it("only links validated Spotify track identifiers", () => {
  expect(listeningLink(uri(1))).toBe("https://open.spotify.com/track/0000000000000000000001");
  expect(listeningLink("javascript:alert(1)")).toBeNull();
  expect(listeningLink(null)).toBeNull();
  expect(
    hiddenListeningTrack(
      { url: null, artist: "An artist", album: "An album" },
      { ...visibleListening, tracks: ["invalid-uri"] },
    ),
  ).toBe(false);
});

it("exposes only the approved read route and leaves archive and write boundaries closed", async () => {
  await seed(4);
  const env = {
    CURRENT: current,
    HISTORY: database,
    ASSETS: { fetch: async () => new Response("site") },
  };
  expect((await worker.fetch(new Request("https://music.example/api/listening"), env)).status).toBe(
    200,
  );
  for (const path of [
    "/api/archive",
    "/api/explore",
    "/api/history",
    "/api/history/status",
    "/api/listening/visibility",
  ]) {
    expect((await worker.fetch(new Request(`https://music.example${path}`), env)).status).toBe(403);
  }
  expect(
    (
      await worker.fetch(
        new Request("https://music.example/api/now-playing", { method: "PUT", body: "{}" }),
        env,
      )
    ).status,
  ).toBe(403);
});

it("honors listening removals in now-playing and fails closed when the policy is unreadable", async () => {
  const playback = JSON.stringify({
    state: "playing",
    service: "Spotify",
    observed: Date.now(),
    track: {
      title: "A song",
      artist: "An artist",
      album: "An album",
      url: listeningLink(uri(1)),
      artwork: null,
    },
  });
  for (const hidden of [
    { ...visibleListening, tracks: [uri(1)] },
    { ...visibleListening, artists: ["An artist"] },
    { ...visibleListening, albums: [{ artist: "An artist", album: "An album" }] },
  ]) {
    const env = {
      CURRENT: {
        ...current,
        get: async (key: string) => (key === "playback" ? playback : JSON.stringify(hidden)),
      },
      ASSETS: { fetch: async () => new Response("site") },
    };
    const response = await worker.fetch(new Request("https://music.example/api/now-playing"), env);
    expect(await response.json()).toEqual({ state: "idle", track: null });
  }
  const env = {
    CURRENT: {
      ...current,
      get: async (key: string) => (key === "playback" ? playback : "invalid"),
    },
    ASSETS: { fetch: async () => new Response("site") },
  };
  expect(
    (await worker.fetch(new Request("https://music.example/api/now-playing"), env)).status,
  ).toBe(503);
});

it("leaves plays under thirty seconds out of totals but keeps them in the log", async () => {
  await seed(8);
  await database
    .prepare("UPDATE listening_plays SET ms_played = CASE WHEN uri = ? THEN 29999 ELSE 30000 END")
    .bind(uri(0))
    .run();
  const page = await read();
  expect(page.summary.plays).toBe(7);
  expect(page.tracks.map((track) => track.uri)).not.toContain(uri(0));
  expect(page.recent).toHaveLength(8);
});

it("ranks albums by sittings of three songs ahead of repeated songs", async () => {
  const insert = database.prepare(`INSERT INTO listening_plays
    (account_id, played_at, uri, title, artist, album, collected_at)
    VALUES ('owner-private-id', ?, ?, 'Song', 'Artist', ?, ?)`);
  const heard = (album: string, song: number, minutesAgo: number) =>
    insert.bind(now - minutesAgo * 60_000, uri(song), album, now);
  await database.batch([
    ...Array.from({ length: 9 }, (_, index) => heard("Looped", 1, 500 + index)),
    ...[0, 100].flatMap((sitting) =>
      [2, 3, 4].map((song) => heard("Played through", song, sitting + song)),
    ),
  ]);
  const page = await read();
  expect(page.albums.map(({ title, plays, listens }) => [title, plays, listens])).toEqual([
    ["Played through", 6, 2],
    ["Looped", 9, 0],
  ]);
});

it("ranks live collaborations under the first credited artist, keeping names with commas", async () => {
  const insert = database.prepare(`INSERT INTO listening_plays
    (account_id, played_at, uri, title, artist, album, collected_at)
    VALUES ('owner-private-id', ?, ?, 'Song', ?, 'Record', ?)`);
  const credits = [
    "Anna Wise",
    "Anna Wise, Maurice II",
    "Tyler, The Creator",
    "Tyler, The Creator, Guest",
    "Hidden, Guest",
  ];
  await database.batch(
    credits.map((artist, index) => insert.bind(now - index * 60_000, uri(index), artist, now)),
  );
  const page = await readListening(database, {
    days: "30",
    cursor: null,
    now,
    hidden: { ...visibleListening, artists: ["Hidden"] },
    commaNames: ["Tyler, The Creator"],
  }).pipe(Effect.runPromise);
  expect(page.artists.map(({ title, plays }) => [title, plays])).toEqual([
    ["Anna Wise", 2],
    ["Tyler, The Creator", 2],
  ]);
});
