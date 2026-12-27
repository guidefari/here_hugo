import { readFile } from "node:fs/promises";
import type { D1Database } from "@cloudflare/workers-types";
import { Schema } from "effect";
import { Miniflare } from "miniflare";
import { afterAll, beforeAll, expect, it } from "vitest";
import { listeningArchive } from "../../apps/spotify/worker/listening-archive";
import { savedLibrary } from "../../apps/spotify/worker/saved-library";
import { ListeningArchivePage } from "./listening";
import { SavedPage } from "./saved-library";
import type { Store } from "./token-store";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "library-browsing",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: {
            "index.js": { type: "esm", contents: "export default { fetch() {} }" },
          },
        },
        env: { HISTORY: { type: "d1", id: "library-browsing-test" } },
      },
    },
  ],
});
const database = await runtime.getD1Database("HISTORY");
const now = Date.parse("2026-12-18T12:00:00Z");
const historical = Date.parse("2012-04-01T10:00:00Z");
const id = (index: number) => String(index).padStart(22, "0");
const uri = (index: number) => `spotify:track:${id(index)}`;
const current: Store = {
  get: async (key) =>
    key === "listening:hidden"
      ? JSON.stringify({
          tracks: [uri(31)],
          artists: ["Removed artist"],
          albums: [{ artist: "Artist", album: "Removed album" }],
        })
      : null,
  put: async () => {},
};

function savedRequest(params: Record<string, string> = {}, store = current) {
  return savedLibrary(
    new Request(`https://music.example/api/listening/saved?${new URLSearchParams(params)}`),
    database,
    store,
  );
}

async function savedPage(params: Record<string, string> = {}) {
  const response = await savedRequest(params);
  expect(response.status).toBe(200);
  return Schema.decodeUnknownSync(SavedPage)(await response.json());
}

async function archivePage(cursor: string | null, time: number) {
  const params = new URLSearchParams(cursor ? { cursor } : {});
  const response = await listeningArchive(
    new Request(`https://music.example/api/listening/archive?${params}`),
    database,
    current,
    time,
  );
  expect(response.status).toBe(200);
  return Schema.decodeUnknownSync(ListeningArchivePage)(await response.json());
}

beforeAll(async () => {
  for (const folder of [
    "20261218053551_calm_dark_beast",
    "20261227132905_play_duration",
    "20261218093406_saved_music_library",
    "20261227082201_library_tag_overrides",
  ]) {
    const migration = await readFile(
      new URL(`./history-migrations/${folder}/migration.sql`, import.meta.url),
      "utf8",
    );
    for (const statement of migration.split("--> statement-breakpoint").filter((s) => s.trim())) {
      await database.prepare(statement).run();
    }
  }
  await database
    .prepare(
      "INSERT INTO history_sync (source, account_id, last_success_at) VALUES ('spotify', 'owner', ?)",
    )
    .bind(now)
    .run();
  const save = (account: string, n: number, title: string, artist = "Artist", album = "Album") =>
    database
      .prepare("INSERT INTO saved_tracks VALUES (?, ?, ?, ?, ?, ?)")
      .bind(account, id(n), title, artist, album, historical);
  const play = (account: string, n: number, artist = "Artist") =>
    database
      .prepare(
        "INSERT INTO listening_plays (account_id, played_at, uri, title, artist, album, collected_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(account, historical, uri(n), `Track ${n}`, artist, "Album", now);
  const entry = (
    account: string,
    service: string,
    kind: string,
    n: number,
    title: string,
    artist = "Artist",
    album = "",
  ) =>
    database
      .prepare("INSERT INTO library_entries VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(
        account,
        service,
        kind,
        `internal-${n}`,
        title,
        artist,
        album,
        "https://tidal.com/album/sample",
      );
  await database.batch([
    ...Array.from({ length: 31 }, (_, n) => save("owner", n, `Only save ${n}`)),
    save("owner", 31, "Hidden track"),
    save("owner", 32, "Hidden by artist", "Removed artist"),
    save("owner", 33, "Hidden by album", "Artist", "Removed album"),
    save("other", 34, "Other account"),
    save("owner", 35, "Literal 100%_unique", "Special Artist", "Special Album"),
    ...Array.from({ length: 31 }, (_, n) => play("owner", n)),
    play("owner", 31),
    play("owner", 32, "Removed artist"),
    play("other", 33),
    ...Array.from({ length: 21 }, (_, n) =>
      entry("owner", "tidal", "album", n, `Some album ${String(n).padStart(2, "0")}`),
    ),
    entry("owner", "tidal", "album", 21, "Removed album"),
    entry("other", "tidal", "album", 22, "Other account"),
    entry("owner", "apple_music", "artist", 23, "Apple artist", ""),
    entry("owner", "apple_music", "artist", 24, "Removed artist", ""),
    entry("owner", "bandcamp", "playlist", 25, "Bandcamp playlist"),
    entry("owner", "spotify", "album", 26, "Spotify album"),
  ]);
});
afterAll(() => runtime.dispose());

it("pages the full saved track catalogue with same-timestamp ties and excludes hidden and other-account rows", async () => {
  const first = await savedPage();
  expect(first.items).toHaveLength(20);
  expect(first.items[0]).toMatchObject({ title: "Literal 100%_unique", savedAt: historical });
  expect(first.nextCursor).not.toBeNull();
  const last = await savedPage({ cursor: first.nextCursor ?? "" });
  expect(last.nextCursor).toBeNull();
  expect([...first.items, ...last.items].map((item) => item.title)).toEqual([
    "Literal 100%_unique",
    ...Array.from({ length: 31 }, (_, n) => `Only save ${30 - n}`),
  ]);
});

it("searches the entire catalogue by literal title, artist or album and binds the cursor to its filter", async () => {
  for (const q of ["100%_UNIQUE", "special artist", "Special Album"]) {
    expect((await savedPage({ q })).items.map((item) => item.title)).toEqual([
      "Literal 100%_unique",
    ]);
  }
  expect((await savedPage({ q: "Only save 0" })).items.map((item) => item.title)).toEqual([
    "Only save 0",
    "Only save 30",
    "Only save 20",
    "Only save 10",
  ]);
  expect((await savedPage({ q: "hidden" })).items).toEqual([]);
  const first = await savedPage({ q: "only save" });
  expect((await savedRequest({ q: "different", cursor: first.nextCursor ?? "" })).status).toBe(400);
  expect(
    (await savedRequest({ service: "tidal", kind: "album", cursor: first.nextCursor ?? "" }))
      .status,
  ).toBe(400);
  expect((await savedRequest({ cursor: "{}" })).status).toBe(400);
  expect((await savedRequest({ service: "other" })).status).toBe(400);
  expect((await savedRequest({ kind: "playlist" })).status).toBe(400);
  expect((await savedRequest({}, { ...current, get: async () => "{}" })).status).toBe(503);
});

it("filters and pages offline snapshots without exposing account or internal entry IDs", async () => {
  const first = await savedPage({ service: "tidal", kind: "album" });
  expect(first.items).toHaveLength(20);
  expect(JSON.stringify(first)).not.toMatch(/internal-|accountId|entryId/);
  const last = await savedPage({ service: "tidal", kind: "album", cursor: first.nextCursor ?? "" });
  expect(last.items.map((item) => item.title)).toEqual(["Some album 20"]);
  expect(last.nextCursor).toBeNull();
  const filtered = await savedPage({ service: "tidal", kind: "album", q: "20" });
  expect(filtered.items).toEqual(last.items);
  for (const [service, kind, title] of [
    ["apple_music", "artist", "Apple artist"],
    ["bandcamp", "playlist", "Bandcamp playlist"],
    ["spotify", "album", "Spotify album"],
  ] as const) {
    expect((await savedPage({ service, kind })).items.map((item) => item.title)).toEqual([title]);
  }
});

it("paginates the play archive past the 90-day window and keeps old snapshot cursors usable", async () => {
  const first = await archivePage(null, now);
  expect(first.recent).toHaveLength(30);
  expect(first.recent[0]?.playedAt).toBe(historical);
  expect(first.nextCursor).not.toBeNull();
  const last = await archivePage(first.nextCursor, now + 3 * 86_400_000);
  expect(last.recent.map((track) => track.uri)).toEqual([uri(0)]);
  expect(last.nextCursor).toBeNull();
});

it("combines and normalizes search terms in the D1 fallback before ranking and pagination", async () => {
  const rows = Array.from({ length: 44 }, (_, n) => ({
    id: id(1000 + n),
    title: n < 22 ? "Uthando reprise" : "Uthando",
  }));
  try {
    await database.batch(
      rows.map((row) =>
        database
          .prepare("INSERT INTO saved_tracks VALUES (?, ?, ?, ?, ?, ?)")
          .bind("owner", row.id, row.title, "Sjáva", "Isina Muva", historical),
      ),
    );
    expect((await savedPage({ q: "sjava uthando" })).items).toHaveLength(20);
    expect((await savedPage({ q: "MUVA uthando SJAVA" })).items).toHaveLength(20);
    expect((await savedPage({ q: "sjava absent" })).items).toEqual([]);
    const first = await savedPage({ q: "uthando" });
    expect(first.items.every((item) => item.title === "Uthando")).toBe(true);
    const second = await savedPage({ q: "uthando", cursor: first.nextCursor ?? "" });
    const third = await savedPage({ q: "uthando", cursor: second.nextCursor ?? "" });
    const items = [...first.items, ...second.items, ...third.items];
    expect(items).toHaveLength(44);
    expect(new Set(items.map((item) => item.url)).size).toBe(44);
    expect(third.nextCursor).toBeNull();
    expect((await savedRequest({ q: "sjava", cursor: first.nextCursor ?? "" })).status).toBe(400);
    const withHidden: Store = {
      ...current,
      get: async (key) =>
        key === "listening:hidden"
          ? JSON.stringify({ tracks: [], artists: ["Sjáva"], albums: [] })
          : null,
    };
    const hidden = await savedRequest({ q: "sjava uthando" }, withHidden);
    expect(hidden.status).toBe(200);
    expect(Schema.decodeUnknownSync(SavedPage)(await hidden.json()).items).toEqual([]);
  } finally {
    await database.batch(
      rows.map((row) =>
        database.prepare("DELETE FROM saved_tracks WHERE track_id = ?").bind(row.id),
      ),
    );
  }
});

it("uses the same search rules for imported albums and keeps other accounts excluded", async () => {
  try {
    await database.batch(
      ["owner", "other"].map((account) =>
        database
          .prepare("INSERT INTO library_entries VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(
            account,
            "tidal",
            "album",
            "search-test",
            "Déjà-vu",
            "Beyoncé",
            "Été",
            "https://tidal.com/album/search-test",
          ),
      ),
    );
    const page = await savedPage({ service: "tidal", kind: "album", q: "beyonce deja ete" });
    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.title).toBe("Déjà-vu");
    expect(JSON.stringify(page)).not.toMatch(/account_id|entry_id|other/);
  } finally {
    await database.prepare("DELETE FROM library_entries WHERE entry_id = 'search-test'").run();
  }
});

it("keeps a library-sized fallback search to one scoped indexed read and one tag override batch", async () => {
  const statements: Array<string> = [];
  const counted: D1Database = {
    prepare(query) {
      statements.push(query);
      return database.prepare(query);
    },
    batch: database.batch.bind(database),
    exec: database.exec.bind(database),
    withSession: database.withSession.bind(database),
    dump: database.dump.bind(database),
  };
  try {
    await database
      .prepare(
        `WITH RECURSIVE fixture(n) AS (
          SELECT 1 UNION ALL SELECT n + 1 FROM fixture WHERE n < 16215
        )
        INSERT INTO saved_tracks (account_id, track_id, title, artist, album, saved_at)
        SELECT 'owner', printf('%022d', n + 100000), 'Benchmark catalogue',
          'Fixture artist', 'Fixture album', n FROM fixture`,
      )
      .run();
    const response = await savedLibrary(
      new Request("https://music.example/api/listening/saved?q=catalogue%20fixture"),
      counted,
      { ...current, get: async () => null },
    );
    expect(response.status).toBe(200);
    const page = Schema.decodeUnknownSync(SavedPage)(await response.json());
    expect(page.items).toHaveLength(20);
    expect(page.nextCursor).not.toBeNull();
    expect(page.tagStatus).toBe("ready");
    expect(statements).toHaveLength(2);
    expect(statements[1]).toContain("json_each");
    const query = statements[0];
    expect(query).toBeDefined();
    const plan = await database
      .prepare(`EXPLAIN QUERY PLAN ${query}`)
      .bind("spotify", "[]", "[]", "[]", 50_001)
      .all<{ detail: string }>();
    expect(plan.results.map((row) => row.detail).join("\n")).toContain("saved_tracks_page");
    const tagQuery = statements[1];
    expect(tagQuery).toBeDefined();
    const tagsPlan = await database
      .prepare(`EXPLAIN QUERY PLAN ${tagQuery}`)
      .bind(JSON.stringify(page.items.map((item) => item.tags?.key)))
      .all<{ detail: string }>();
    expect(tagsPlan.results.map((row) => row.detail).join("\n")).toContain("INDEX");
  } finally {
    await database.prepare("DELETE FROM saved_tracks WHERE title = 'Benchmark catalogue'").run();
  }
});

it("fails explicitly rather than returning incomplete search results above the fallback scan budget", async () => {
  try {
    await database
      .prepare(
        `WITH RECURSIVE fixture(n) AS (
          SELECT 1 UNION ALL SELECT n + 1 FROM fixture WHERE n < 50001
        )
        INSERT INTO library_entries
          (account_id, service, kind, entry_id, title, artist, album, url)
        SELECT 'owner', 'bandcamp', 'artist', 'budget-' || n,
          'Budget artist', '', '', null FROM fixture`,
      )
      .run();
    const response = await savedRequest({ service: "bandcamp", kind: "artist", q: "budget" });
    expect(response.status).toBe(503);
  } finally {
    await database
      .prepare("DELETE FROM library_entries WHERE service = 'bandcamp' AND kind = 'artist'")
      .run();
  }
});
