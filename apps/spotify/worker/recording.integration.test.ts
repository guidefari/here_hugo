import { readFile } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { afterAll, expect, it } from "vitest";
import { recording } from "./recording";
import { recordingIndex } from "./evidence";
import { directory, directoryKey } from "./recording-directory";
import { archiveBuilder, bucket } from "./recording-archive";
import { liveFrom } from "../shared/atlas";
import { RecordingPage } from "../shared/recording";
import { Schema } from "effect";
import { artistCreditsKey } from "../../../packages/spotify-api/artist-credits";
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
    .prepare(
      "INSERT INTO listening_plays(account_id,played_at,uri,title,artist,album,collected_at) VALUES(?,?,?,'Song','Artist','Record',?)",
    )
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
    plays: 2,
    measured: 2,
    measuredMs: 94_000,
    qualified: 1,
    first: 1,
    last: liveFrom,
    months: [
      { month: "2026-12", plays: 1 },
      { month: "1970-01", plays: 1 },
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

const otherId = "c".repeat(22),
  albumId = "d".repeat(22),
  otherAlbumId = "e".repeat(22),
  artistId = "f".repeat(22);
const albumRef = { service: "spotify", id: albumId };
const otherAlbumRef = { service: "spotify", id: otherAlbumId };
const artistRefs = [{ service: "spotify", id: artistId, name: "Artist" }];
const liked = (trackId: string, likedAlbumId: string, album: string) => ({
  ...shared,
  trackId,
  album,
  albumId: likedAlbumId,
  savedAt: 1,
});
const bothLikes = [liked(id, albumId, "Record"), liked(otherId, otherAlbumId, "Reissue")];
const spotifyUrl = (key: string) => `https://open.spotify.com/track/${key}`;

type Options = {
  readonly likes?: ReadonlyArray<ReturnType<typeof liked>>;
  readonly completed?: number;
  readonly index?: boolean;
  readonly hiddenArtists?: ReadonlyArray<string>;
  readonly credit?: string;
  readonly grouped?: boolean;
  readonly artist?: string;
};

function linked(options: Options) {
  const { entries } = fixture();
  const reads: Array<string> = [];
  const artist = options.artist ?? shared.artist;
  const editions = [
    ...spotify.map((track) => ({ ...track, artist })),
    { ...shared, artist, trackId: otherId, album: "Reissue", savedAt: 1 },
  ];
  const grouped = options.grouped === false ? [] : editions;
  const songs = [{ ...apple, artist }];
  entries.set(
    directoryKey,
    JSON.stringify(directory(grouped, songs, recordingIndex(grouped, songs))),
  );
  for (const track of [otherId, "g".repeat(22)]) {
    entries.set(bucket(track), entries.get(bucket(track)) ?? "{}");
  }
  entries.set(
    "spotify:likes:v1",
    JSON.stringify({
      checked: 1,
      completed: options.completed ?? 1,
      tracks: (options.likes ?? bothLikes).map((track) => ({ ...track, artist })),
    }),
  );
  if (options.index !== false) {
    const credits = (options.credit ?? artist)
      .split(", ")
      .map((name, i) => ({ id: i ? "h".repeat(22) : artistId, name }));
    entries.set(
      artistCreditsKey,
      JSON.stringify({ version: 1, capturedAt: 1, tracks: { [id]: credits, [otherId]: credits } }),
    );
  }
  entries.set(
    "listening:hidden",
    JSON.stringify({ ...visibleListening, artists: options.hiddenArtists ?? [] }),
  );
  const current = {
    get: async (key: string) => {
      reads.push(key);
      return entries.get(key) ?? null;
    },
    put: async () => {
      throw new Error("Recording reads must not write");
    },
  };
  const read = async (key: string) => {
    const response = await recording(
      new Request(`https://test/api/listening/recording?id=${key}`),
      db,
      current,
      liveFrom + 100,
    );
    expect(response.status).toBe(200);
    return Schema.decodeUnknownSync(RecordingPage)(await response.json());
  };
  return { reads, read };
}

it("gives each Spotify edition its own refs and leaves Apple editions plain", async () => {
  const { read } = linked({});
  const page = await read(otherId);
  expect(page).toMatchObject({
    primaryAlbum: "Reissue",
    primaryAlbumRef: otherAlbumRef,
    primaryArtistRefs: artistRefs,
  });
  const byUrl = (url: string) => page.editions.find((edition) => edition.url === url);
  expect(byUrl(spotifyUrl(id))).toMatchObject({ albumRef, artistRefs });
  expect(byUrl(spotifyUrl(otherId))).toMatchObject({ albumRef: otherAlbumRef, artistRefs });
  expect(byUrl(apple.url)).toBeDefined();
  expect(byUrl(apple.url)).not.toHaveProperty("albumRef");
  expect(byUrl(apple.url)).not.toHaveProperty("artistRefs");
  const fromApple = await read("apple:123");
  expect(fromApple.primaryAlbum).toBe("Record");
  expect(fromApple).not.toHaveProperty("primaryAlbumRef");
  expect(fromApple).not.toHaveProperty("primaryArtistRefs");
});

it("withholds refs for hidden artists and mismatched credits or albums", async () => {
  const proven = await linked({ artist: "Artist, Guest" }).read(id);
  expect(proven).toHaveProperty("primaryArtistRefs");
  for (const options of [
    { artist: "Artist, Guest", hiddenArtists: ["Guest"] },
    { credit: "Someone Else" },
  ]) {
    const page = await linked(options).read(id);
    expect(page).not.toHaveProperty("primaryArtistRefs");
    for (const edition of page.editions) {
      expect(edition).not.toHaveProperty("artistRefs");
    }
  }
  const page = await linked({ likes: [liked(id, albumId, "Other album")] }).read(id);
  expect(page).not.toHaveProperty("primaryAlbumRef");
  expect(page).toHaveProperty("primaryArtistRefs");
});

it("leaves removed likes and missing metadata plain without changing the response", async () => {
  const baseline = await linked({ likes: [] }).read(id);
  expect(JSON.stringify(baseline)).not.toMatch(/albumRef|artistRefs|AlbumRef|ArtistRefs/);
  expect(await linked({ index: false }).read(id)).toEqual(baseline);
  expect(await linked({ completed: 0 }).read(id)).toEqual(baseline);
  const removed = await linked({ likes: [liked(otherId, otherAlbumId, "Reissue")] }).read(id);
  expect(removed).not.toHaveProperty("primaryAlbumRef");
  expect(removed.editions.find((e) => e.url === spotifyUrl(id))).not.toHaveProperty("albumRef");
});

it("reads likes and credits once across editions and the saved-track fallback", async () => {
  const saved = "g".repeat(22);
  const group = linked({});
  await group.read(id);
  const fallback = linked({ grouped: false, likes: [liked(saved, albumId, "Record")] });
  expect((await fallback.read(saved)).primaryAlbumRef).toEqual(albumRef);
  for (const { reads } of [group, fallback]) {
    expect(reads.filter((key) => key === "spotify:likes:v1")).toHaveLength(1);
    expect(reads.filter((key) => key === artistCreditsKey)).toHaveLength(1);
  }
});
