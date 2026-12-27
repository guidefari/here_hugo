import { readFile } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { afterAll, expect, it } from "vitest";
import { listening } from "./listening";
import { listeningArchive } from "./listening-archive";
import { listeningTimeline } from "./listening-timeline";
import { Schema } from "effect";
import {
  ListeningArchivePage,
  ListeningPage,
  visibleListening,
} from "../../../packages/spotify-api/listening";
import { TimelinePage } from "../shared/timeline";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "refs",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: { "index.js": { type: "esm", contents: "export default {}" } },
        },
        env: { HISTORY: { type: "d1", id: "refs-test" } },
      },
    },
  ],
});
afterAll(() => runtime.dispose());
const db = await runtime.getD1Database("HISTORY");
for (const migration of [
  "20261218053551_calm_dark_beast",
  "20261227132905_play_duration",
  "20261220011937_listening_observations",
]) {
  const sql = await readFile(
    new URL(
      `../../../packages/spotify-api/history-migrations/${migration}/migration.sql`,
      import.meta.url,
    ),
    "utf8",
  );
  for (const statement of sql.split("--> statement-breakpoint")) {
    await db.prepare(statement).run();
  }
}
await db.prepare("INSERT INTO history_sync(source,account_id) VALUES('spotify','owner')").run();

const id = (n: number) => String(n).padStart(22, "0");
const albumId = id(90);
const day = Date.UTC(2026, 11, 18);
const now = day + 3_600_000;
const play = (at: number, uri: string, artist: string, album: string) =>
  db
    .prepare(
      "INSERT INTO listening_plays(account_id,played_at,uri,title,artist,album,collected_at) VALUES('owner',?,?,'Title',?,?,?)",
    )
    .bind(at, uri, artist, album, at)
    .run();
const uri = (n: number) => `spotify:track:${id(n)}`;
const like = (n: number, artist: string, album = "Album") => ({
  trackId: id(n),
  albumId,
  title: "Title",
  artist,
  album,
  savedAt: 1,
});
const credit = (artistId: number, name: string) => ({ id: id(artistId), name });
const index = {
  version: 1,
  capturedAt: 1,
  tracks: {
    [id(1)]: [credit(50, "Artist"), credit(51, "Guest")],
    [id(2)]: [credit(50, "Artist")],
    [id(3)]: [credit(52, "Secret")],
    [id(4)]: [credit(50, "Artist")],
    [id(5)]: [credit(50, "Artist")],
  },
};

await play(day + 1, uri(1), "Artist, Guest", "Album");
await play(day + 2, uri(2), "Someone Else", "Album");
await play(day + 3, uri(3), "Secret", "Album");
await play(day + 4, uri(4), "Artist", "Other album");
await play(day + 5, uri(6), "Artist", "Album");
await play(day + 6, "lastfm:one", "Artist, Guest", "Album");
await play(day + 7, uri(5), "Artist", "Album");

function store(options: {
  tracks?: ReadonlyArray<
    Omit<ReturnType<typeof like>, "albumId"> & { readonly albumId: string | null }
  >;
  completed?: number;
  likes?: boolean;
  credits?: boolean;
  hidden?: typeof visibleListening;
}) {
  const reads: Array<string> = [];
  const tracks = options.tracks ?? [
    like(1, "Artist, Guest"),
    like(2, "Artist"),
    like(3, "Secret"),
    like(4, "Artist"),
  ];
  return {
    reads,
    get: async (key: string) => {
      reads.push(key);
      if (key === "listening:hidden") {
        return JSON.stringify(options.hidden ?? visibleListening);
      }
      if (key === "spotify:likes:v1") {
        return options.likes === false
          ? null
          : JSON.stringify({ checked: 1, completed: options.completed ?? 1, tracks });
      }
      if (key === "spotify:artist-credits:v1") {
        return options.credits === false ? null : JSON.stringify(index);
      }
      throw new Error(`Unexpected read: ${key}`);
    },
    put: async () => {
      throw new Error("Listening reads must not write");
    },
  };
}

const archive = async (current: ReturnType<typeof store>) => {
  const response = await listeningArchive(
    new Request("https://example.org/api/listening/archive"),
    db,
    current,
    now,
  );
  expect(response.status).toBe(200);
  return Schema.decodeUnknownSync(ListeningArchivePage)(await response.json());
};
const legacy = async (current: ReturnType<typeof store>) => {
  const response = await listening(
    new Request("https://example.org/api/listening?days=7"),
    db,
    current,
    now,
  );
  expect(response.status).toBe(200);
  return Schema.decodeUnknownSync(ListeningPage)(await response.json());
};
const timeline = async (current: ReturnType<typeof store>) => {
  const response = await listeningTimeline(
    new Request("https://example.org/api/listening/timeline?day=2026-12-18&zone=UTC"),
    db,
    current,
    now,
  );
  expect(response.status).toBe(200);
  const page = Schema.decodeUnknownSync(TimelinePage)(await response.json());
  return page.entries.filter((entry) => entry.kind === "play");
};

const byUri = (rows: ReadonlyArray<{ uri: string }>, target: string) =>
  rows.find((row) => row.uri === target);
const loaders = [
  ["archive", async (current: ReturnType<typeof store>) => (await archive(current)).recent],
  ["legacy", async (current: ReturnType<typeof store>) => (await legacy(current)).recent],
  ["timeline", timeline],
] as const;

it.each(loaders)("%s links only proven artists and albums from current likes", async (_, read) => {
  const rows = await read(store({}));
  expect(byUri(rows, uri(1))).toMatchObject({
    artistRefs: [
      { service: "spotify", id: id(50), name: "Artist" },
      { service: "spotify", id: id(51), name: "Guest" },
    ],
    albumRef: { service: "spotify", id: albumId },
  });
  const mismatch = byUri(rows, uri(2));
  expect(mismatch).not.toHaveProperty("artistRefs");
  expect(mismatch).toHaveProperty("albumRef");
  const albumMismatch = byUri(rows, uri(4));
  expect(albumMismatch).toHaveProperty("artistRefs");
  expect(albumMismatch).not.toHaveProperty("albumRef");
  expect(byUri(rows, uri(6))).not.toHaveProperty("artistRefs");
  expect(byUri(rows, uri(6))).toHaveProperty("albumRef", { service: "spotify", id: albumId });
  expect(byUri(rows, uri(3))).toHaveProperty("albumRef", { service: "spotify", id: albumId });
  expect(byUri(rows, uri(5))).not.toHaveProperty("artistRefs");
  expect(byUri(rows, "lastfm:one")).not.toHaveProperty("artistRefs");
  expect(byUri(rows, "lastfm:one")).not.toHaveProperty("albumRef");
});

it.each(loaders)("%s links an unliked play only to a unique liked album", async (_, read) => {
  const other = { ...like(2, "Artist"), albumId: id(91) };
  const ambiguous = await read(store({ tracks: [like(1, "Artist, Guest"), other] }));
  expect(byUri(ambiguous, uri(6))).not.toHaveProperty("albumRef");
  expect(byUri(ambiguous, uri(1))).toHaveProperty("albumRef", { service: "spotify", id: albumId });
  const unrelated = { ...like(3, "Secret"), albumId: id(91) };
  const unique = await read(store({ tracks: [like(2, "Artist"), unrelated] }));
  expect(byUri(unique, uri(6))).toHaveProperty("albumRef", { service: "spotify", id: albumId });
  expect(byUri(unique, uri(3))).toHaveProperty("albumRef", { service: "spotify", id: id(91) });
  const unidentified = await read(
    store({ tracks: [{ ...like(1, "Artist, Guest"), albumId: null }, other] }),
  );
  expect(byUri(unidentified, uri(1))).toHaveProperty("albumRef", {
    service: "spotify",
    id: id(91),
  });
});

it("links albums on the albums chart", async () => {
  const page = await legacy(store({}));
  const chart = page.albums.filter((rank) => rank.title === "Album");
  expect(chart.find((rank) => rank.detail === "Artist")).toHaveProperty("albumRef", {
    service: "spotify",
    id: albumId,
  });
  expect(chart.find((rank) => rank.detail === "Someone Else")).toHaveProperty("albumRef");
  expect(page.albums.find((rank) => rank.title === "Other album")).not.toHaveProperty("albumRef");
});

it.each(loaders)("%s hides refs for a hidden individual artist", async (_, read) => {
  const current = store({
    tracks: [like(1, "Artist, Guest")],
    hidden: { tracks: [], artists: ["Guest"], albums: [] },
  });
  const row = byUri(await read(current), uri(1));
  expect(row).toBeDefined();
  expect(row).not.toHaveProperty("artistRefs");
});

it.each(loaders)("%s leaves a removed like and missing metadata plain", async (_, read) => {
  const baseline = await read(store({ tracks: [] }));
  for (const row of baseline) {
    expect(row).not.toHaveProperty("artistRefs");
    expect(row).not.toHaveProperty("albumRef");
  }
  for (const current of [
    store({ likes: false }),
    store({ credits: false }),
    store({ completed: 0 }),
  ]) {
    expect(await read(current)).toEqual(baseline);
  }
});

it.each(loaders)("%s reads likes and credits once regardless of rows", async (_, read) => {
  const current = store({});
  await read(current);
  const keys = current.reads.filter(
    (key) => !["listening:hidden", "apple:recent", "spotify:comma-artists:v1"].includes(key),
  );
  expect(keys.sort()).toEqual(["spotify:artist-credits:v1", "spotify:likes:v1"]);
});

it.each(loaders)("%s survives malformed likes and credits", async (_, read) => {
  const baseline = await read(store({ tracks: [] }));
  const broken = {
    ...store({}),
    get: async (key: string) => {
      if (key === "listening:hidden") {
        return JSON.stringify(visibleListening);
      }
      return "{";
    },
  };
  expect(await read(broken)).toEqual(baseline);
});
