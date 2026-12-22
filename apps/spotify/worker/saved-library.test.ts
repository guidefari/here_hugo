import { readFile } from "node:fs/promises";
import { Schema } from "effect";
import { Miniflare } from "miniflare";
import { afterAll, beforeAll, expect, it } from "vitest";
import { artistCreditsKey } from "../../../packages/spotify-api/artist-credits";
import { visibleListening } from "../../../packages/spotify-api/listening";
import { SavedPage } from "../../../packages/spotify-api/saved-library";
import { savedLibrary } from "./saved-library";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "saved-artist-refs",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: { "index.js": { type: "esm", contents: "export default { fetch() {} }" } },
        },
        env: { HISTORY: { type: "d1", id: "saved-artist-refs-test" } },
      },
    },
  ],
});
const database = await runtime.getD1Database("HISTORY");
const id = (n: number) => String(n).padStart(22, "0");
const credit = { id: id(90), name: "Artist, With Comma" };
const tracks = Array.from({ length: 25 }, (_, n) => ({
  trackId: id(n),
  title: `Song ${n}`,
  artist: credit.name,
  album: "Album",
  albumId: id(80),
  savedAt: 1000 - n,
}));
const snapshot = JSON.stringify({ checked: 2, completed: 1, tracks });
const index = JSON.stringify({
  version: 1,
  capturedAt: 123,
  tracks: Object.fromEntries<ReadonlyArray<typeof credit>>([
    ...tracks.map((track): [string, ReadonlyArray<typeof credit>] => [track.trackId, [credit]]),
    [id(99), [credit]],
  ]),
});
const parsePage = Schema.decodeUnknownSync(SavedPage);

function current(likes: string | null = snapshot, credits: string | null = index) {
  const values = new Map([
    ["spotify:likes:v1", likes],
    [artistCreditsKey, credits],
    [
      "listening:hidden",
      JSON.stringify({
        ...visibleListening,
        tracks: [`spotify:track:${id(0)}`],
      }),
    ],
  ]);
  const reads: Array<string> = [];
  return {
    values,
    reads,
    get: async (key: string) => {
      reads.push(key);
      return values.get(key) ?? null;
    },
    put: async () => {
      throw new Error("Saved browsing must not write");
    },
  };
}

function request(cursor?: string) {
  const params = new URLSearchParams({ service: "spotify", kind: "track", q: "Song" });
  if (cursor) {
    params.set("cursor", cursor);
  }
  return new Request(`https://music.test/api/listening/saved?${params}`);
}

beforeAll(async () => {
  for (const folder of ["20261218053551_calm_dark_beast", "20261218093406_saved_music_library"]) {
    const migration = await readFile(
      new URL(
        `../../../packages/spotify-api/history-migrations/${folder}/migration.sql`,
        import.meta.url,
      ),
      "utf8",
    );
    for (const statement of migration.split("--> statement-breakpoint").filter((s) => s.trim())) {
      await database.prepare(statement).run();
    }
  }
  await database
    .prepare(
      "INSERT INTO history_sync (source, account_id, last_success_at) VALUES ('spotify', 'owner', 1)",
    )
    .run();
  await database
    .prepare(
      "INSERT INTO saved_tracks (account_id, track_id, title, artist, album, saved_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind("owner", id(99), "Song archived", credit.name, "Album", 1)
    .run();
});
afterAll(() => runtime.dispose());

it("enriches current visible saved pages with one index read while preserving search cursors", async () => {
  const store = current();
  const response = await savedLibrary(request(), database, store);
  expect(response.status).toBe(200);
  const first = parsePage(await response.json());
  expect(first.items).toHaveLength(20);
  expect(first.items[0]?.title).toBe("Song 1");
  expect(first.items.every((item) => item.artistRefs?.[0]?.id === credit.id)).toBe(true);
  expect(first.items[0]?.artistRefs?.[0]?.name).toBe(credit.name);
  expect(store.reads.filter((key) => key === artistCreditsKey)).toHaveLength(1);
  expect(store.reads.filter((key) => key === "spotify:likes:v1")).toHaveLength(1);
  expect(first.nextCursor).not.toBeNull();
  const second = parsePage(
    await (await savedLibrary(request(first.nextCursor ?? undefined), database, store)).json(),
  );
  expect(second.items).toHaveLength(4);
  expect(second.items[0]?.title).toBe("Song 21");
  expect(second.nextCursor).toBeNull();
  expect(store.reads.filter((key) => key === artistCreditsKey)).toHaveLength(2);
  expect(JSON.stringify([...first.items, ...second.items])).not.toMatch(
    /capturedAt|version|trackId|Song 0/,
  );
});

it("omits refs for combined credits containing a hidden individual without changing rows", async () => {
  const hiddenCredit = { id: id(91), name: "Hidden Artist" };
  const combined = `${credit.name}, ${hiddenCredit.name}`;
  const mixed = [
    { ...tracks[1], artist: combined },
    { ...tracks[2], artist: hiddenCredit.name },
    tracks[3],
  ];
  const store = current(
    JSON.stringify({ checked: 2, completed: 1, tracks: mixed }),
    JSON.stringify({
      version: 1,
      capturedAt: 123,
      tracks: {
        [id(1)]: [credit, hiddenCredit],
        [id(2)]: [hiddenCredit],
        [id(3)]: [credit],
      },
    }),
  );
  store.values.set(
    "listening:hidden",
    JSON.stringify({ ...visibleListening, artists: [hiddenCredit.name] }),
  );
  const page = parsePage(await (await savedLibrary(request(), database, store)).json());
  expect(page.items.map((item) => item.title)).toEqual(["Song 1", "Song 3"]);
  expect(page.items[0]?.artist).toBe(combined);
  expect(page.items[0]?.artistRefs).toBeUndefined();
  expect(page.items[1]?.artistRefs).toEqual([{ service: "spotify", ...credit }]);
});

it.each([null, "{", "{}", JSON.stringify({ version: 1, capturedAt: 1, tracks: { bad: [] } })])(
  "preserves saved pages when the optional index is absent or corrupt: %s",
  async (credits) => {
    const response = await savedLibrary(request(), database, current(snapshot, credits));
    expect(response.status).toBe(200);
    const page = parsePage(await response.json());
    expect(page.items).toHaveLength(20);
    expect(page.items.every((item) => item.artistRefs === undefined)).toBe(true);
    expect(page.items.every((item) => item.albumRef?.id === id(80))).toBe(true);
    expect(page.nextCursor).not.toBeNull();
  },
);

it("does not infer artist identities from changed display credits or missing index rows", async () => {
  const store = current(
    snapshot,
    JSON.stringify({
      version: 1,
      capturedAt: 1,
      tracks: {
        [id(1)]: [{ ...credit, name: "Changed name" }],
        [id(2)]: [
          { id: id(91), name: "Artist" },
          { id: id(92), name: "With Comma" },
        ],
      },
    }),
  );
  const page = parsePage(await (await savedLibrary(request(), database, store)).json());
  expect(page.items[0]?.artistRefs).toBeUndefined();
  expect(page.items[1]?.artistRefs).toEqual([
    { service: "spotify", id: id(91), name: "Artist" },
    { service: "spotify", id: id(92), name: "With Comma" },
  ]);
  expect(page.items.slice(2).every((item) => item.artistRefs === undefined)).toBe(true);
});

it("keeps legacy D1 fallback rows unlinked even when a stale private index retains their IDs", async () => {
  const store = current(null);
  const response = await savedLibrary(request(), database, store);
  expect(response.status).toBe(200);
  const page = parsePage(await response.json());
  expect(page.items).toEqual([
    {
      title: "Song archived",
      artist: credit.name,
      album: "Album",
      savedAt: 1,
      url: `https://open.spotify.com/track/${id(99)}`,
    },
  ]);
  expect(store.reads).not.toContain(artistCreditsKey);
});

it("degrades optional index storage failures without hiding saved tracks", async () => {
  const store = current();
  const response = await savedLibrary(request(), database, {
    ...store,
    get: async (key) => {
      if (key === artistCreditsKey) {
        throw new Error("PRIVATE_INDEX_FAILURE");
      }
      return store.get(key);
    },
  });
  expect(response.status).toBe(200);
  const page = parsePage(await response.json());
  expect(page.items).toHaveLength(20);
  expect(page.items.every((item) => item.artistRefs === undefined)).toBe(true);
});
