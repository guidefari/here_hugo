import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { Schema } from "effect";
import { Miniflare } from "miniflare";
import { readFile } from "node:fs/promises";
import { artistCreditsKey } from "./artist-credits";
import { EntityPage, entityPageSize, visibleListening } from "./listening";
import type { ListeningVisibility } from "./listening";
import { listeningEntities } from "../../apps/spotify/worker/listening-entities";
import type { Store } from "./token-store";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "entities",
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
        env: { HISTORY: { type: "d1", id: "entities-test" } },
      },
    },
  ],
});
const database = await runtime.getD1Database("HISTORY");
const now = Date.parse("2026-12-18T12:00:00Z");
const december = Date.parse("2026-12-01T00:00:00Z");
const uri = (index: number) => `spotify:track:${String(index).padStart(22, "0")}`;
const store = (hidden: typeof ListeningVisibility.Type | string = visibleListening): Store => ({
  get: async () => (typeof hidden === "string" ? hidden : JSON.stringify(hidden)),
  put: async () => {},
});

const insert = (at: number, track: number, artist: string, album: string, account = "owner") =>
  database
    .prepare(
      "INSERT INTO listening_plays (account_id, played_at, uri, title, artist, album, collected_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(account, at, uri(track), `Track ${track}`, artist, album, now);

async function get(query: string, current = store()) {
  const response = await listeningEntities(
    new Request(`https://music.example/api/listening/entities?${query}`),
    database,
    current,
    now,
  );
  return response;
}
async function page(query: string, current = store()) {
  const response = await get(query, current);
  expect(response.status).toBe(200);
  return Schema.decodeUnknownSync(EntityPage)(await response.json());
}
async function everything(kind: string, month = "2026-12", extra = "", current = store()) {
  const items = [];
  let cursor: string | null = null;
  let pages = 0;
  do {
    const next = await page(
      `kind=${kind}&month=${month}${extra}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
      current,
    );
    items.push(...next.items);
    cursor = next.nextCursor;
    pages += 1;
  } while (cursor);
  return { items, pages };
}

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
        "INSERT INTO history_sync (source, account_id, last_success_at) VALUES ('spotify', 'owner', ?)",
      )
      .bind(now),
  ]);
});
afterAll(() => runtime.dispose());

it("lists every entity in the month across pages, ordered by plays then key, with complete totals", async () => {
  const count = entityPageSize * 2 + 7;
  await database.batch(
    Array.from({ length: count }, (_, index) =>
      insert(
        december + index * 60_000,
        index + 1,
        `Artist ${String(index).padStart(3, "0")}`,
        `Album ${index}`,
      ),
    ),
  );
  for (const kind of ["artists", "albums", "tracks"]) {
    const { items, pages } = await everything(kind);
    expect(pages).toBe(3);
    expect(items).toHaveLength(count);
    expect(new Set(items.map((item) => `${item.title}|${item.detail}`)).size).toBe(count);
    const first = await page(`kind=${kind}&month=2026-12`);
    expect(first.total).toBe(count);
    expect(first.plays).toBe(count);
  }
  const { items } = await everything("artists");
  const titles = items.map((item) => item.title);
  expect(titles).toEqual(titles.slice().sort());
});

it("counts an album once however its songs credit guests", async () => {
  await database.batch([
    insert(december + 1, 1, "Lead", "Record"),
    insert(december + 2, 2, "Lead, Guest", "Record"),
    insert(december + 3, 3, "Lead, Other Guest", "Record"),
    insert(december + 4, 4, "Leader", "Record"),
    insert(december + 5, 5, "Someone, Lead", "Record"),
    insert(december + 6, 6, "Lead", "Second record"),
    insert(december + 7, 7, "Tyler, The Creator", "Third"),
    insert(december + 8, 8, "Tyler, The Creator, Guest", "Third"),
    insert(december + 9, 9, "Pair, One", "Fourth"),
    insert(december + 10, 10, "Pair, Two", "Fourth"),
  ]);
  const albums = await page("kind=albums&month=2026-12");
  expect(albums.items.map(({ title, detail, plays }) => [title, detail, plays])).toEqual([
    ["Record", "Lead", 3],
    ["Fourth", "Pair", 2],
    ["Third", "Tyler, The Creator", 2],
    ["Second record", "Lead", 1],
    ["Record", "Leader", 1],
    ["Record", "Someone, Lead", 1],
  ]);
  expect(albums).toMatchObject({ plays: 10, total: 6 });
  expect((await page("kind=artists&month=2026-12")).total).toBe(9);
});

it("pages merged albums without repeating or dropping one", async () => {
  const count = entityPageSize + 5;
  await database.batch(
    Array.from({ length: count * 2 }, (_, index) => {
      const lead = `Artist ${String(index % count).padStart(3, "0")}`;
      return insert(december + index, index + 1, index < count ? lead : `${lead}, Guest`, "Same");
    }),
  );
  const { items, pages } = await everything("albums");
  expect(pages).toBe(2);
  expect(items).toHaveLength(count);
  expect(new Set(items.map((item) => item.detail)).size).toBe(count);
  expect(items.every((item) => item.plays === 2)).toBe(true);
});

it("orders by play count first and breaks ties deterministically", async () => {
  await database.batch([
    insert(december + 1, 1, "Tie B", "Z"),
    insert(december + 2, 2, "Tie A", "Z"),
    insert(december + 3, 3, "Top", "Z"),
    insert(december + 4, 3, "Top", "Z"),
    insert(december + 5, 4, "Tie C", "Z"),
  ]);
  const first = await page("kind=artists&month=2026-12");
  expect(first.items.map((item) => [item.title, item.plays])).toEqual([
    ["Top", 2],
    ["Tie A", 1],
    ["Tie B", 1],
    ["Tie C", 1],
  ]);
});

it("keeps pagination stable when plays arrive after the first page", async () => {
  await database.batch(
    Array.from({ length: entityPageSize + 3 }, (_, index) =>
      insert(december + index, index + 1, `Artist ${String(index).padStart(3, "0")}`, "A"),
    ),
  );
  const first = await page("kind=artists&month=2026-12");
  await insert(now + 1000, 900, "Latecomer", "A").run();
  await insert(now + 2000, 1, "Artist 000", "A").run();
  const second = await page(
    `kind=artists&month=2026-12&cursor=${encodeURIComponent(first.nextCursor ?? "")}`,
  );
  const seen = new Set([...first.items, ...second.items].map((item) => item.title));
  expect(seen.size).toBe(entityPageSize + 3);
  expect(seen.has("Latecomer")).toBe(false);
});

it("uses exact calendar month boundaries in the requested offset", async () => {
  const startsAt = Date.UTC(2026, 10, 1) - 2 * 3_600_000;
  const endsAt = Date.UTC(2026, 11, 1) - 2 * 3_600_000;
  await database.batch([
    insert(startsAt - 1, 1, "Before", "A"),
    insert(startsAt, 2, "First instant", "A"),
    insert(endsAt - 1, 3, "Last instant", "A"),
    insert(endsAt, 4, "Next month", "A"),
  ]);
  const local = await page("kind=artists&month=2026-11&offset=120");
  expect(local.items.map((item) => item.title).sort()).toEqual(["First instant", "Last instant"]);
  expect(local.plays).toBe(2);
  const utc = await page("kind=artists&month=2026-11");
  expect(utc.items.map((item) => item.title).sort()).toEqual(["Last instant", "Next month"]);
  const december = await page("kind=artists&month=2026-12&offset=120");
  expect(december.items.map((item) => item.title)).toEqual(["Next month"]);
});

it("reports the earliest visible play and keeps empty months empty", async () => {
  await insert(Date.parse("2026-10-05T10:00:00Z"), 1, "Early", "A").run();
  const empty = await page("kind=albums&month=2026-12");
  expect(empty).toMatchObject({ items: [], total: 0, plays: 0, nextCursor: null });
  expect(empty.earliest).toBe(Date.parse("2026-10-05T10:00:00Z"));
});

it("applies removals to items, totals and earliest, and isolates the verified account", async () => {
  await database.batch([
    insert(Date.parse("2026-11-01T00:00:00Z"), 1, "Hidden artist", "H"),
    insert(december + 1, 2, "Hidden artist", "H"),
    insert(december + 2, 3, "Shown", "Hidden album"),
    insert(december + 3, 4, "Shown", "Fine album"),
    insert(december + 4, 5, "Shown", "Fine album"),
    insert(december + 5, 6, "Other", "Z", "someone-else"),
  ]);
  const hidden = {
    tracks: [uri(5)],
    artists: ["Hidden artist"],
    albums: [{ artist: "Shown", album: "Hidden album" }],
  };
  for (const kind of ["artists", "albums", "tracks"]) {
    const result = await page(`kind=${kind}&month=2026-12`, store(hidden));
    expect(JSON.stringify(result)).not.toContain("Hidden");
    expect(JSON.stringify(result)).not.toContain("Other");
    expect(result.plays).toBe(1);
    expect(result.total).toBe(1);
    expect(result.items.reduce((sum, item) => sum + item.plays, 0)).toBe(1);
    expect(result.earliest).toBe(december + 3);
    expect(result.items.every((item) => item.uri !== uri(5))).toBe(true);
  }
  expect((await page("kind=artists&month=2026-12")).plays).toBe(4);
});

it("rejects malformed parameters and fails closed on unreadable visibility", async () => {
  await insert(december + 1, 1, "A", "A").run();
  const bad = [
    "kind=playlists&month=2026-12",
    "kind=artists&month=2026-13",
    "kind=artists&month=1999-01",
    "kind=artists&month=2027-01",
    "kind=artists&month=2026-12&offset=9999",
    "kind=artists&month=2026-12&offset=1.5",
    "kind=artists&month=2026-12&cursor=nope",
    `kind=artists&month=2026-12&cursor=${encodeURIComponent(JSON.stringify({ plays: 1, key: "x", until: Date.parse("2026-11-30T00:00:00Z") }))}`,
    `kind=artists&month=2026-12&cursor=${encodeURIComponent(JSON.stringify({ plays: 1, key: "x", until: now + 5 }))}`,
  ];
  for (const query of bad) {
    expect((await get(query)).status, query).toBe(400);
  }
  expect((await get("kind=artists&month=2026-12", store("not json"))).status).toBe(503);
  const post = await listeningEntities(
    new Request("https://music.example/api/listening/entities", { method: "POST" }),
    database,
    store(),
    now,
  );
  expect(post.status).toBe(405);
  expect(
    (
      await listeningEntities(
        new Request("https://music.example/x?kind=artists&month=2026-12"),
        undefined,
        store(),
        now,
      )
    ).status,
  ).toBe(503);
});

const trackId = (index: number) => uri(index).slice(14);
const artistId = "a".repeat(22);
const likedStore = (hidden: typeof ListeningVisibility.Type = visibleListening) => {
  const reads: Array<string> = [];
  const entries = new Map([
    ["listening:hidden", JSON.stringify(hidden)],
    [
      "spotify:likes:v1",
      JSON.stringify({
        checked: 1,
        completed: 1,
        tracks: [
          {
            trackId: trackId(1),
            title: "Track 1",
            artist: "Singer",
            album: "Album",
            url: `https://open.spotify.com/track/${trackId(1)}`,
            savedAt: 1,
          },
        ],
      }),
    ],
    [
      artistCreditsKey,
      JSON.stringify({
        version: 1,
        capturedAt: 1,
        tracks: { [trackId(1)]: [{ id: artistId, name: "Singer" }] },
      }),
    ],
  ]);
  const current: Store = {
    get: async (key) => {
      reads.push(key);
      return entries.get(key) ?? null;
    },
    put: async () => {},
  };
  return { current, reads };
};

it("adds proven artist refs to track ranks only, matching the displayed credit", async () => {
  await database.batch([
    insert(december + 1, 1, "Singer", "Album"),
    insert(december + 2, 2, "Singer", "Album"),
  ]);
  const tracks = await page("kind=tracks&month=2026-12", likedStore().current);
  expect(tracks.items.map((item) => item.artistRefs)).toEqual([
    [{ service: "spotify", id: artistId, name: "Singer" }],
    undefined,
  ]);
  expect(tracks.items[0]).not.toHaveProperty("albumRef");
  for (const [kind, expected] of [
    ["artists", ["listening:hidden", "spotify:comma-artists:v1"]],
    ["albums", ["listening:hidden", "spotify:likes:v1", artistCreditsKey]],
  ] as const) {
    const { current, reads } = likedStore();
    const result = await page(`kind=${kind}&month=2026-12`, current);
    expect(result.items.every((item) => item.artistRefs === undefined)).toBe(true);
    expect(result.items.every((item) => item.albumRef === undefined)).toBe(true);
    expect(reads).toEqual(expected);
  }
  const empty = likedStore();
  await page("kind=tracks&month=2026-11", empty.current);
  expect(empty.reads).toEqual(["listening:hidden"]);
});
