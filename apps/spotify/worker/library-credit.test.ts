import { readFile } from "node:fs/promises";
import { Schema } from "effect";
import { Miniflare } from "miniflare";
import { afterAll, expect, it } from "vitest";
import worker from "./index";
import { creditNames, libraryCredit } from "./library-credit";
import { CreditNames } from "../shared/credit-split";
import { LibraryCreditPage } from "../shared/library-credit";
import { artistCreditsKey } from "../../../packages/spotify-api/artist-credits";
import { commaArtistsKey } from "../../../packages/spotify-api/comma-artists";
import { visibleListening } from "../../../packages/spotify-api/listening";
import type { LikedTrack } from "../../../packages/spotify-api/liked-metadata";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "credit",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: { "index.js": { type: "esm", contents: "export default {}" } },
        },
        env: { HISTORY: { type: "d1", id: "credit-test" } },
      },
    },
  ],
});
afterAll(() => runtime.dispose());
const db = await runtime.getD1Database("HISTORY");
const migration = await readFile(
  new URL(
    "../../../packages/spotify-api/history-migrations/20261218053551_calm_dark_beast/migration.sql",
    import.meta.url,
  ),
  "utf8",
);
for (const statement of migration.split("--> statement-breakpoint")) {
  await db.prepare(statement).run();
}
await db
  .prepare(
    await readFile(
      new URL(
        "../../../packages/spotify-api/history-migrations/20261227132905_play_duration/migration.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  )
  .run();
await db.prepare("INSERT INTO history_sync(source,account_id) VALUES('spotify','owner')").run();

const id = (n: number) => String(n).padStart(22, "0");
const uri = (n: number) => `spotify:track:${id(n)}`;
const solo = { id: id(80), name: "Sjava" };
const guest = { id: id(81), name: "A-Reece" };
const homonym = { id: id(82), name: "Sjava" };
const duet = "Sjava, A-Reece";
const track = (n: number, artist = "Sjava", album = "Album"): LikedTrack => ({
  trackId: id(n),
  title: `Song ${n}`,
  artist,
  album,
  albumId: id(90),
  savedAt: 1000 - n,
  isrc: "PRIVATE_ISRC",
});

const play = (at: number, n: number, artist: string, album = "Album", account = "owner") =>
  db
    .prepare(
      "INSERT INTO listening_plays(account_id,played_at,uri,title,artist,album,collected_at) VALUES(?,?,?,?,?,?,?)",
    )
    .bind(account, at, uri(n), `Song ${n}`, artist, album, at)
    .run();

await play(100, 1, "Sjava");
await play(200, 1, "Sjava");
await play(300, 2, duet);
await play(400, 3, "Sjava", "Other");
await play(500, 4, "sjava");
await play(600, 5, "Sjava Band");
await play(700, 6, "Someone, Sjava");
await play(800, 7, "Sjava", "Album", "stranger");

function cache(
  tracks: ReadonlyArray<LikedTrack> = [track(1), track(2, duet)],
  credits: Record<string, ReadonlyArray<typeof solo>> = {
    [id(1)]: [solo],
    [id(2)]: [solo, guest],
  },
  hidden = visibleListening,
) {
  const values = new Map([
    ["spotify:likes:v1", JSON.stringify({ checked: 2, completed: 1, tracks })],
    [artistCreditsKey, JSON.stringify({ version: 1, capturedAt: 1, tracks: credits })],
    ["listening:hidden", JSON.stringify(hidden)],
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
      throw new Error("Credit pages must not write");
    },
  };
}

const request = (query: Record<string, string> | string = { artist: "Sjava" }, method = "GET") =>
  new Request(`https://music.test/api/listening/library/credit?${new URLSearchParams(query)}`, {
    method,
  });
const parsePage = Schema.decodeUnknownSync(LibraryCreditPage);
const load = async (current: ReturnType<typeof cache>, query?: Record<string, string>) => {
  const response = await libraryCredit(request(query), db, current);
  expect(response.status).toBe(200);
  return parsePage(await response.json());
};

it("matches solo and individual credits with constant reads", async () => {
  const current = cache();
  const response = await worker.fetch(request({ artist: "  Sjava  " }), {
    CURRENT: current,
    HISTORY: db,
    ASSETS: {
      fetch: async () => {
        throw new Error("No asset fallback");
      },
    },
  });
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const page = parsePage(await response.json());
  expect(page).toMatchObject({ artist: "Sjava", album: null, savedTotal: 2, confirmedAlbums: [] });
  expect(page.items.map((item) => item.title)).toEqual(["Song 1", "Song 2"]);
  expect(page.items[1]).toMatchObject({
    albumRef: { service: "spotify", id: id(90) },
    artistRefs: [
      { service: "spotify", ...solo },
      { service: "spotify", ...guest },
    ],
  });
  expect(page.confirmedArtists).toEqual([{ service: "spotify", ...solo }]);
  expect(page.history).toMatchObject({ plays: 5, first: 100, last: 700 });
  expect(page.history.tracks.map((row) => [row.title, row.plays, row.last])).toEqual([
    ["Song 1", 2, 200],
    ["Song 2", 1, 300],
    ["Song 3", 1, 400],
    ["Song 6", 1, 700],
  ]);
  expect(page.history.tracks[0]?.url).toBe(`https://open.spotify.com/track/${id(1)}`);
  expect(current.reads.sort()).toEqual(["listening:hidden", artistCreditsKey, "spotify:likes:v1"]);
  expect(JSON.stringify(page)).not.toMatch(/PRIVATE|trackId/);
});

it("matches each individual of a joined Spotify credit with or without proof", async () => {
  for (const credits of [undefined, {}]) {
    for (const [artist, titles] of [
      ["Sjava", ["Song 1", "Song 2"]],
      ["A-Reece", ["Song 2"]],
    ] as const) {
      const page = await load(cache(undefined, credits), { artist });
      expect(page.items.map((item) => item.title)).toEqual(titles);
    }
  }
  const reece = await load(cache(), { artist: "A-Reece" });
  expect(reece.history.plays).toBe(1);
  expect((await load(cache(), { artist: duet })).savedTotal).toBe(0);
});

it("keeps a provider's comma name whole", async () => {
  const tyler = { id: id(83), name: "Tyler, The Creator" };
  await play(900, 30, tyler.name);
  await play(901, 31, `Guest, ${tyler.name}`);
  const current = cache([track(30, tyler.name), track(31, `Guest, ${tyler.name}`)], {
    [id(30)]: [tyler],
  });
  const whole = await load(current, { artist: tyler.name });
  expect(whole.savedTotal).toBe(2);
  expect(whole.history.plays).toBe(2);
  for (const artist of ["Tyler", "The Creator"]) {
    const part = await load(current, { artist });
    expect(part.savedTotal).toBe(0);
    expect(part.history.plays).toBe(0);
  }
});

it("never splits non-Spotify text", async () => {
  const insert = db.prepare(
    "INSERT INTO listening_plays(account_id,played_at,uri,title,artist,album,collected_at) VALUES('owner',?,?,'Apple song',?,?,?)",
  );
  await insert.bind(910, "apple:1", "Ann & Bo", "Album", 910).run();
  await insert.bind(911, "apple:2", "Cy, Di", "Album", 911).run();
  for (const [artist, plays] of [
    ["Ann & Bo", 1],
    ["Ann", 0],
    ["Bo", 0],
    ["Cy, Di", 1],
    ["Cy", 0],
  ] as const) {
    expect((await load(cache(), { artist })).history.plays).toBe(plays);
  }
});

it("matches wildcard characters literally in names longer than D1 LIKE patterns allow", async () => {
  const name = `100%_${"long ".repeat(12)}name`;
  await play(920, 40, `Guest, ${name}, Other`);
  await play(921, 41, `Guest, ${name.replace("%_", "xy")}`);
  const page = await load(cache(), { artist: name });
  expect(page.history.plays).toBe(1);
});

it("lists visible comma names from the index", async () => {
  const tyler = { id: id(83), name: "Tyler, The Creator" };
  const earth = { id: id(84), name: "Earth, Wind & Fire" };
  const credits = { [id(1)]: [solo], [id(30)]: [tyler], [id(31)]: [earth, tyler] };
  const tracks = [track(30, tyler.name), track(31, `${earth.name}, ${tyler.name}`, "Secret")];
  const names = async (hidden = visibleListening, current = cache(tracks, credits, hidden)) => {
    const response = await creditNames(
      new Request("https://music.test/api/listening/credit-names"),
      current,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=3600");
    return Schema.decodeUnknownSync(CreditNames)(await response.json()).names;
  };
  expect(await names()).toEqual([earth.name, tyler.name]);
  expect(await names({ ...visibleListening, artists: [earth.name] })).toEqual([tyler.name]);
  expect(await names({ ...visibleListening, tracks: [uri(31)] })).toEqual([tyler.name]);
  expect(
    await names({
      ...visibleListening,
      albums: [{ artist: `${earth.name}, ${tyler.name}`, album: "Secret" }],
    }),
  ).toEqual([tyler.name]);
  const unindexed = cache();
  unindexed.values.delete(artistCreditsKey);
  expect(await names(visibleListening, unindexed)).toEqual([]);
  expect(unindexed.reads.sort()).toEqual(["listening:hidden", artistCreditsKey, commaArtistsKey]);
  const routed = await worker.fetch(new Request("https://music.test/api/listening/credit-names"), {
    CURRENT: cache(tracks, credits),
    ASSETS: {
      fetch: async () => {
        throw new Error("No asset fallback");
      },
    },
  });
  expect(await routed.json()).toEqual({ names: [earth.name, tyler.name] });
});

it("publishes played comma names only when a recorded track is visible", async () => {
  const earth = { id: id(84), name: "Earth, Wind & Fire" };
  const tyler = "Tyler, The Creator";
  const current = cache([track(31, earth.name)], { [id(31)]: [earth] });
  const seen = (n: number, artist = tyler, album = "Album") => ({ uri: uri(n), artist, album });
  const names = async (
    tracks: ReadonlyArray<ReturnType<typeof seen>>,
    hidden: Partial<typeof visibleListening> = {},
  ) => {
    current.values.set(commaArtistsKey, JSON.stringify({ names: [{ name: tyler, tracks }] }));
    current.values.set("listening:hidden", JSON.stringify({ ...visibleListening, ...hidden }));
    const response = await creditNames(
      new Request("https://music.test/api/listening/credit-names"),
      current,
    );
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=3600");
    return Schema.decodeUnknownSync(CreditNames)(await response.json()).names;
  };
  expect(await names([seen(50)])).toEqual([earth.name, tyler]);
  expect(await names([seen(50)], { tracks: [uri(50)] })).toEqual([earth.name]);
  expect(await names([seen(50), seen(51)], { tracks: [uri(50)] })).toEqual([earth.name, tyler]);
  expect(
    await names([seen(50, tyler, "Secret")], { albums: [{ artist: tyler, album: "Secret" }] }),
  ).toEqual([earth.name]);
  expect(await names([seen(50, `${tyler}, Guest`)], { artists: ["Guest"] })).toEqual([earth.name]);
  expect(await names([seen(50)], { artists: [tyler] })).toEqual([earth.name]);
  current.values.set(commaArtistsKey, "broken");
  current.values.set("listening:hidden", JSON.stringify(visibleListening));
  const response = await creditNames(
    new Request("https://music.test/api/listening/credit-names"),
    current,
  );
  expect(await response.json()).toEqual({ names: [earth.name] });
});

it("does not match partial or differently cased names", async () => {
  const tracks = [track(4, "sjava"), track(5, "Sjava Band"), track(6, "Someone Sjava")];
  const page = await load(cache(tracks, {}), { artist: "Sjav" });
  expect(page.savedTotal).toBe(0);
  expect(page.history.plays).toBe(0);
  expect((await load(cache(tracks, {}))).savedTotal).toBe(0);
});

it("returns an empty page for unknown names", async () => {
  const page = await load(cache(), { artist: "Nobody" });
  expect(page).toMatchObject({
    savedTotal: 0,
    items: [],
    confirmedArtists: [],
    history: { plays: 0, first: null, last: null, tracks: [] },
    nextOffset: null,
  });
});

it("lists homonyms separately", async () => {
  const page = await load(cache([track(1), track(3)], { [id(1)]: [solo], [id(3)]: [homonym] }));
  expect(page.confirmedArtists).toEqual([
    { service: "spotify", ...solo },
    { service: "spotify", ...homonym },
  ]);
});

it("narrows album pages to the exact album text and confirms distinct albums", async () => {
  const tracks = [
    track(1),
    { ...track(2, duet), albumId: id(91) },
    track(3, "Sjava", "Other"),
    track(4, "Sjava", "album"),
  ];
  const page = await load(cache(tracks), { artist: "Sjava", album: "Album" });
  expect(page.items.map((item) => item.title)).toEqual(["Song 1", "Song 2"]);
  expect(page.confirmedAlbums).toEqual([
    { service: "spotify", id: id(90) },
    { service: "spotify", id: id(91) },
  ]);
  expect(page.history.plays).toBe(4);
});

it.each([
  [{ artist: "Sjava" }, { ...visibleListening, artists: ["Sjava"] }],
  [
    { artist: "Sjava", album: "Album" },
    { ...visibleListening, albums: [{ artist: "Sjava", album: "Album" }] },
  ],
])("returns 404 for hidden targets %o", async (query, hidden) => {
  const response = await libraryCredit(request(query), db, cache(undefined, undefined, hidden));
  expect(response.status).toBe(404);
  expect(await response.text()).toBe("");
});

it("excludes hidden tracks, albums and individual credits from saves and history", async () => {
  const hiddenTrack = await load(
    cache(undefined, undefined, { ...visibleListening, tracks: [uri(1)] }),
  );
  expect(hiddenTrack.items.map((item) => item.title)).toEqual(["Song 2"]);
  expect(hiddenTrack.history.plays).toBe(3);
  const hiddenCredit = await load(
    cache(undefined, undefined, { ...visibleListening, artists: [guest.name] }),
  );
  expect(hiddenCredit.items.map((item) => item.title)).toEqual(["Song 1"]);
  expect(hiddenCredit.history.plays).toBe(4);
  expect(JSON.stringify(hiddenCredit)).not.toContain(guest.name);
  const hiddenAlbum = await load(
    cache(undefined, undefined, {
      ...visibleListening,
      albums: [{ artist: duet, album: "Album" }],
    }),
  );
  expect(hiddenAlbum.savedTotal).toBe(1);
  expect(hiddenAlbum.history.plays).toBe(4);
});

it("finds every song on an album by any of the joined artists", async () => {
  const album = "hang in there";
  await play(3000, 201, "MIKE, Sideshow", album);
  await play(3001, 202, "MIKE", album);
  await play(3002, 203, "MIKE", album);
  await play(3003, 204, "Stranger", album);
  await play(3004, 205, "MIKE", "Elsewhere");
  const saved = [track(206, "Sideshow", album), track(207, "Stranger", album)];
  const page = await load(cache(saved, {}), { artist: "MIKE, Sideshow", album });
  expect(page.items.map((item) => item.title)).toEqual(["Song 206"]);
  expect(page.history.tracks.map((row) => row.title).sort()).toEqual([
    "Song 201",
    "Song 202",
    "Song 203",
  ]);
  expect(page.albumCredits).toEqual(["MIKE"]);
  expect(JSON.stringify(page)).not.toContain("Stranger");
  const everyone = await load(cache([], {}), { artist: "Sideshow", album });
  expect(everyone.albumCredits).toEqual(["MIKE", "Sideshow"]);
  expect((await load(cache(), { artist: "MIKE, Sideshow" })).history.plays).toBe(0);
  expect(await load(cache(), { artist: "MIKE" })).not.toHaveProperty("albumCredits");
});

it("keeps hidden rules for joined album targets", async () => {
  const album = "Hidden rules";
  await play(3100, 211, "MIKE, Sideshow", album);
  await play(3101, 212, "MIKE", album);
  await play(3102, 213, "MIKE, Guest", album);
  const query = { artist: "MIKE, Sideshow", album };
  for (const hidden of [
    { ...visibleListening, artists: ["Sideshow"] },
    { ...visibleListening, albums: [{ artist: "Sideshow", album }] },
    { ...visibleListening, albums: [{ artist: "MIKE, Sideshow", album }] },
  ]) {
    const response = await libraryCredit(request(query), db, cache([], {}, hidden));
    expect(response.status).toBe(404);
  }
  const page = await load(cache([], {}, { ...visibleListening, artists: ["Guest"] }), query);
  expect(page.history.plays).toBe(2);
  expect(JSON.stringify(page)).not.toContain("Guest");
});

it("splits joined album targets around remembered comma names", async () => {
  const name = "Tyler, The Creator";
  const album = "Comma album";
  await play(3200, 221, name, album);
  await play(3201, 222, "The Creator", album);
  const current = cache([], {});
  current.values.set(
    commaArtistsKey,
    JSON.stringify({ names: [{ name, tracks: [{ uri: uri(221), artist: name, album }] }] }),
  );
  const page = await load(current, { artist: `Guest, ${name}`, album });
  expect(page.history.plays).toBe(1);
  expect(page.albumCredits).toEqual([name]);
});

it("returns up to 100 history tracks for an album", async () => {
  for (let n = 0; n < 101; n++) {
    await play(4000 + n, 300 + n, "Maker", "Long album");
  }
  const page = await load(cache(), { artist: "Maker", album: "Long album" });
  expect(page.history.plays).toBe(101);
  expect(page.history.tracks).toHaveLength(100);
});

it("caps history at the 20 most played tracks while totalling every play", async () => {
  for (let n = 0; n < 22; n++) {
    await play(1000 + n, 100 + n, "Prolific");
  }
  await play(2000, 121, "Prolific");
  const page = await load(cache(), { artist: "Prolific" });
  expect(page.history.plays).toBe(23);
  expect(page.history.tracks).toHaveLength(20);
  expect(page.history.tracks[0]).toMatchObject({ title: "Song 121", plays: 2, last: 2000 });
});

it("pages saves and rejects stale or out of range continuations", async () => {
  const tracks = Array.from({ length: 21 }, (_, n) => track(n));
  const first = await load(cache(tracks, {}));
  expect(first.items).toHaveLength(20);
  expect(first).toMatchObject({ savedTotal: 21, offset: 0, nextOffset: 20 });
  const next = { artist: "Sjava", offset: "20", revision: first.revision };
  const second = await load(cache(tracks, {}), next);
  expect(second.items.map((item) => item.title)).toEqual(["Song 20"]);
  expect(second).toMatchObject({ offset: 20, nextOffset: null, revision: first.revision });
  const changed = await libraryCredit(request(next), db, cache(tracks.slice(1), {}));
  expect(changed.status).toBe(409);
  const beyond = await libraryCredit(request({ ...next, offset: "22" }), db, cache(tracks, {}));
  expect(beyond.status).toBe(409);
});

it.each([
  "",
  "artist=",
  "artist=%20%20",
  "album=Album",
  "artist=Sjava&album=",
  `artist=${"x".repeat(301)}`,
  `artist=Sjava&album=${"x".repeat(301)}`,
  "artist=Sjava&artist=A-Reece",
  "artist=Sjava&offset=-1",
  "artist=Sjava&offset=20",
  "artist=Sjava&revision=bad",
])("rejects malformed filters without reading cache: %s", async (query) => {
  const current = cache();
  expect((await libraryCredit(request(query), db, current)).status).toBe(400);
  expect(current.reads).toEqual([]);
});

it("rejects other methods and reports unavailable storage", async () => {
  expect((await libraryCredit(request(undefined, "POST"), db, cache())).status).toBe(405);
  expect((await libraryCredit(request(), undefined, cache())).status).toBe(503);
  const unready = cache();
  unready.values.delete("spotify:likes:v1");
  expect((await libraryCredit(request(), db, unready)).status).toBe(503);
  const unindexed = cache();
  unindexed.values.delete(artistCreditsKey);
  const page = await load(unindexed);
  expect(page.items.map((item) => item.title)).toEqual(["Song 1", "Song 2"]);
});
