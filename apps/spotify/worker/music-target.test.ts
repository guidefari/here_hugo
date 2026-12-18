import { readFile } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { expect, it, vi } from "vitest";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import type { Playlist } from "../src/playlists";
import { resolveMusicTarget } from "./music-target";
import type { MusicTargetEnv } from "./music-target";

const albumId = "4LH4d3cOWNNsVw41Gqt2kv";
const artistId = "0k17h0D3J5VfsdmQ1iZtE9";
const playlistId = "4qdWudv0CNarx1tDfGCzlv";
const trackId = "0vFOzaXqZHahrZp6enQwQb";
const spotify = "https://open.spotify.com";
const albumUrl = `${spotify}/album/${albumId}`;
const artistUrl = `${spotify}/artist/${artistId}`;
const playlistUrl = `${spotify}/playlist/${playlistId}`;
const trackUrl = `${spotify}/track/${trackId}`;
const spotifyArtwork = "https://i.scdn.co/image/ab67616d00001e02db216ca805faf5fe35df4ee6";

function fixture(
  values: {
    readonly "listening:hidden"?: typeof ListeningVisibility.Type;
    readonly "catalogue:public"?: {
      readonly playlists: ReadonlyArray<typeof Playlist.Type>;
      readonly hidden?: ReadonlyArray<string>;
    };
  } = {},
  provider: MusicTargetEnv["fetch"] = async () => new Response(null, { status: 404 }),
) {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const env: MusicTargetEnv = {
    CURRENT: {
      get: async (key) => {
        if (key !== "listening:hidden" && key !== "catalogue:public") {
          throw new Error(`Unexpected KV lookup: ${key}`);
        }
        return values[key] ? JSON.stringify(values[key]) : null;
      },
      put: async () => {
        throw new Error("The resolver must not write to CURRENT");
      },
    },
    fetch: async (url, init) => {
      requests.push({ url, init });
      return provider(url, init);
    },
  };
  return { env, requests };
}

function spotifyEmbed(entity: unknown) {
  const state = JSON.stringify({ props: { pageProps: { state: { data: { entity } } } } });
  return new Response(`<script id="__NEXT_DATA__" type="application/json">${state}</script>`, {
    headers: { "Content-Type": "text/html" },
  });
}

it("resolves an exact Spotify album URL without using a sample track or supplied metadata", async () => {
  const { env, requests } = fixture({}, async () =>
    spotifyEmbed({
      id: albumId,
      uri: `spotify:album:${albumId}`,
      type: "album",
      title: "The Dark Side of the Moon",
      subtitle: "Pink Floyd",
      visualIdentity: { image: [{ url: spotifyArtwork }] },
    }),
  );

  await expect(
    resolveMusicTarget(`${albumUrl}?title=Forged&si=share#preview`, env),
  ).resolves.toEqual({
    source: "spotify",
    kind: "album",
    providerId: albumId,
    url: albumUrl,
    title: "The Dark Side of the Moon",
    artistName: "Pink Floyd",
    artworkUrl: spotifyArtwork,
  });
  expect(requests.map(({ url }) => url)).toEqual([`${spotify}/embed/album/${albumId}`]);
  expect(requests[0]?.init).toMatchObject({ redirect: "manual", credentials: "omit" });
});

it("resolves a real artist ID and drops artwork outside Spotify's image hosts", async () => {
  const entity = {
    id: artistId,
    uri: `spotify:artist:${artistId}`,
    type: "artist",
    title: "Pink Floyd",
    subtitle: "Top tracks",
    visualIdentity: { image: [{ url: "https://i.scdn.co.example.invalid/image/cover" }] },
  };
  const { env } = fixture({}, async () => spotifyEmbed(entity));
  await expect(
    resolveMusicTarget(`${spotify}/intl-de/artist/${artistId}/?si=share`, env),
  ).resolves.toEqual({
    source: "spotify",
    kind: "artist",
    providerId: artistId,
    url: artistUrl,
    title: "Pink Floyd",
    artistName: "Pink Floyd",
    artworkUrl: null,
  });
  await expect(
    resolveMusicTarget(
      artistUrl,
      fixture(
        { "listening:hidden": { artists: ["Pink Floyd"], tracks: [], albums: [] } },
        async () => spotifyEmbed(entity),
      ).env,
    ),
  ).resolves.toBeNull();
  await expect(resolveMusicTarget(albumUrl, env)).resolves.toBeNull();
});

it("prevents a pasted Spotify album URL from exposing removed library metadata", async () => {
  const hidden = fixture(
    {
      "listening:hidden": {
        artists: [],
        tracks: [],
        albums: [{ artist: "Old artist credit", album: "The Dark Side of the Moon" }],
      },
    },
    async () =>
      spotifyEmbed({
        id: albumId,
        uri: `spotify:album:${albumId}`,
        type: "album",
        title: "The Dark Side of the Moon",
        subtitle: "Pink Floyd",
      }),
  );
  await expect(resolveMusicTarget(albumUrl, hidden.env)).resolves.toBeNull();
});

it("accepts published Spotify playlists only, without asking Spotify about missing or removed IDs", async () => {
  const playlist = {
    id: playlistId,
    title: "Living music",
    description: "",
    owner: "Curator",
    own: true,
    artwork: spotifyArtwork,
    tracks: 22,
    url: playlistUrl,
  };
  const { env, requests } = fixture({ "catalogue:public": { playlists: [playlist] } });
  await expect(resolveMusicTarget(playlistUrl, env)).resolves.toEqual({
    source: "spotify",
    kind: "playlist",
    providerId: playlistId,
    url: playlistUrl,
    title: "Living music",
    artistName: "Curator",
    artworkUrl: spotifyArtwork,
  });
  for (const published of [
    { playlists: [] },
    { playlists: [playlist], hidden: [playlistId] },
    { playlists: [{ ...playlist, url: `${spotify}/playlist/${albumId}` }] },
  ]) {
    const removed = fixture({ "catalogue:public": published });
    await expect(resolveMusicTarget(playlistUrl, removed.env)).resolves.toBeNull();
    expect(removed.requests).toEqual([]);
  }
  expect(requests).toEqual([]);
});

it("uses the collector's D1 metadata for exact track IDs and refuses hidden historical rows", async () => {
  const runtime = new Miniflare({
    workers: [
      {
        config: {
          name: "music-target-history",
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
          env: { HISTORY: { type: "d1", id: "music-target-test" } },
        },
      },
    ],
  });
  try {
    const HISTORY = await runtime.getD1Database("HISTORY");
    const migration = await readFile(
      new URL(
        "../../../packages/spotify-api/history-migrations/20261218053551_calm_dark_beast/migration.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await HISTORY.batch(
      migration
        .split("--> statement-breakpoint")
        .map((statement) => HISTORY.prepare(statement.trim())),
    );
    const insert = (account: string, at: number, title: string, artist: string, album: string) =>
      HISTORY.prepare("insert into listening_plays values (?, ?, ?, ?, ?, ?, ?)").bind(
        account,
        at,
        `spotify:track:${trackId}`,
        title,
        artist,
        album,
        at,
      );
    await HISTORY.batch([
      HISTORY.prepare("insert into history_sync (source, account_id) values ('spotify', 'owner')"),
      insert("owner", 10, "Money", "Pink Floyd", "The Dark Side of the Moon"),
      insert("owner", 5, "Old title", "Earlier credit", "Earlier release"),
      insert("unrelated", 15, "Wrong owner", "Wrong artist", "Wrong release"),
    ]);

    const { env } = fixture();
    await expect(resolveMusicTarget(trackUrl, { ...env, HISTORY })).resolves.toEqual({
      source: "spotify",
      kind: "track",
      providerId: trackId,
      url: trackUrl,
      title: "Money",
      artistName: "Pink Floyd",
      artworkUrl: null,
    });

    const exclusions = { tracks: [], artists: [], albums: [] };
    for (const policy of [
      { ...exclusions, tracks: [`spotify:track:${trackId}`] },
      { ...exclusions, artists: ["Pink Floyd"] },
      { ...exclusions, albums: [{ artist: "Earlier credit", album: "Earlier release" }] },
    ]) {
      const hidden = fixture({ "listening:hidden": policy });
      await expect(resolveMusicTarget(trackUrl, { ...hidden.env, HISTORY })).resolves.toBeNull();
      expect(hidden.requests).toEqual([]);
    }

    const outside = fixture({}, async () =>
      spotifyEmbed({
        id: albumId,
        uri: `spotify:track:${albumId}`,
        type: "track",
        title: "Outside the library",
        artists: [{ name: "Pink Floyd" }],
      }),
    );
    const outsideUrl = `${spotify}/track/${albumId}`;
    await expect(
      resolveMusicTarget(outsideUrl, { ...outside.env, HISTORY }),
    ).resolves.toMatchObject({
      kind: "track",
      title: "Outside the library",
      artistName: "Pink Floyd",
    });

    const albumPolicy = fixture(
      {
        "listening:hidden": {
          ...exclusions,
          albums: [{ artist: "Pink Floyd", album: "Removed release" }],
        },
      },
      outside.env.fetch,
    );
    await expect(
      resolveMusicTarget(outsideUrl, { ...albumPolicy.env, HISTORY }),
    ).resolves.toBeNull();
  } finally {
    await runtime.dispose();
  }
});

it("uses GBFM public audio metadata only when the provider confirms its ID and route", async () => {
  const slug = "night-mix";
  const url = `https://goosebumps.fm/mixes/${slug}`;
  const id = "8876ad9f-fb54-4c2c-82e6-74c1c3440cbc";
  const entity = {
    id,
    slug,
    type: "mix",
    draft: false,
    title: "Night Mix",
    creators: [{ name: "Mixer" }],
    thumbnailUrl: "https://cdn.goosebumps.fm/user-content/private/draft/cover.webp",
    url: "https://example.invalid/audio.mp3",
  };
  const { env, requests } = fixture({}, async () => Response.json(entity));
  await expect(resolveMusicTarget(`${url}?entityId=forged`, env)).resolves.toEqual({
    source: "gbfm",
    kind: "audio",
    entityId: id,
    url,
    title: "Night Mix",
    artistName: "Mixer",
    artworkUrl: null,
  });
  expect(requests.map((request) => request.url)).toEqual([
    `https://api.goosebumps.fm/api/content/audio/mix/${slug}`,
  ]);
  for (const audio of [
    { ...entity, draft: true },
    { ...entity, slug: "other-mix" },
    { ...entity, type: "track" },
    { ...entity, id: "" },
  ]) {
    await expect(
      resolveMusicTarget(url, fixture({}, async () => Response.json(audio)).env),
    ).resolves.toBeNull();
  }
  const artworkUrl = "https://cdn.goosebumps.fm/user-content/public/cover.webp";
  await expect(
    resolveMusicTarget(
      `https://www.goosebumps.fm/tracks/${slug}`,
      fixture({}, async () =>
        Response.json({
          ...entity,
          type: "track",
          artists: [{ name: "Composer" }],
          thumbnailUrl: artworkUrl,
        }),
      ).env,
    ),
  ).resolves.toMatchObject({
    kind: "track",
    url: `https://goosebumps.fm/tracks/${slug}`,
    artistName: "Composer",
    artworkUrl,
  });
});

it("rejects unsupported, ambiguous and credential-bearing URLs before any provider request", async () => {
  const { env, requests } = fixture();
  for (const url of [
    `http://open.spotify.com/album/${albumId}`,
    `https://open.spotify.com.evil.invalid/album/${albumId}`,
    `https://open.spotify.com@127.0.0.1/album/${albumId}`,
    `https://user@open.spotify.com/album/${albumId}`,
    `https://open.spotify.com:444/album/${albumId}`,
    `https://open.spotify.com/extra/../album/${albumId}`,
    `${albumUrl}/extra`,
    `${spotify}/embed/album/${albumId}`,
    "https://spotify.link/shortcut",
    "https://goosebumps.fm/api/content/audio/mix/slug",
    "https://goosebumps.fm/mixes/%2fadmin",
    "https://api.goosebumps.fm/api/music/albums/id",
  ]) {
    await expect(resolveMusicTarget(url, env)).resolves.toBeNull();
  }
  expect(requests).toEqual([]);
});

it("does not follow provider redirects or consume oversized response bodies", async () => {
  const redirected = fixture({}, async () => Response.redirect("https://example.invalid"));
  await expect(resolveMusicTarget(artistUrl, redirected.env)).resolves.toBeNull();
  expect(redirected.requests).toHaveLength(1);
  expect(redirected.requests[0]?.init.redirect).toBe("manual");

  let cancelled = false;
  const oversized = fixture(
    {},
    async () =>
      new Response(
        new ReadableStream({
          start: (controller) => controller.enqueue(new Uint8Array(512 * 1024 + 1)),
          cancel: () => {
            cancelled = true;
          },
        }),
        { headers: { "Content-Type": "text/html" } },
      ),
  );
  await expect(resolveMusicTarget(artistUrl, oversized.env)).resolves.toBeNull();
  expect(cancelled).toBe(true);
  expect(oversized.requests).toHaveLength(1);
});

it("aborts a stalled provider body at the overall deadline", async () => {
  vi.useFakeTimers();
  try {
    let cancelled = false;
    const stalled = fixture(
      {},
      async () =>
        new Response(
          new ReadableStream({
            cancel: () => {
              cancelled = true;
            },
          }),
          { headers: { "Content-Type": "text/html" } },
        ),
    );
    const resolution = resolveMusicTarget(artistUrl, stalled.env);
    await vi.advanceTimersByTimeAsync(4999);
    expect(stalled.requests[0]?.init.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(resolution).resolves.toBeNull();
    expect(stalled.requests[0]?.init.signal?.aborted).toBe(true);
    expect(cancelled).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});
