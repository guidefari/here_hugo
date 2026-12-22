import { expect, it } from "vitest";
import worker from "./index";
import { visibleListening } from "../../../packages/spotify-api/listening";

const id = (n: number) => String(n).padStart(22, "0");
const url = (n: number) => `https://open.spotify.com/track/${id(n)}`;
const track = {
  title: "Title",
  artist: "Artist, Guest",
  album: "Album",
  url: url(1),
  artwork: null,
};
const likes = JSON.stringify({
  checked: 1,
  completed: 1,
  tracks: [
    {
      trackId: id(1),
      albumId: id(90),
      title: "Title",
      artist: track.artist,
      album: track.album,
      savedAt: 1,
    },
  ],
});
const credits = JSON.stringify({
  version: 1,
  capturedAt: 1,
  tracks: {
    [id(1)]: [
      { id: id(50), name: "Artist" },
      { id: id(51), name: "Guest" },
    ],
  },
});
const enrichmentKeys = new Set(["spotify:likes:v1", "spotify:artist-credits:v1"]);

async function read(options: {
  track?: typeof track | null;
  service?: "Spotify" | "Apple Music";
  hidden?: typeof visibleListening;
  likes?: string | null;
  credits?: string | null;
  fail?: boolean;
}) {
  const reads: Array<string> = [];
  const playing = options.track === undefined ? track : options.track;
  const entries = new Map([
    [
      "playback",
      JSON.stringify({
        service: options.service ?? "Spotify",
        state: "playing",
        track: playing,
        observed: Date.now(),
      }),
    ],
    ["listening:hidden", JSON.stringify(options.hidden ?? visibleListening)],
    ["spotify:likes:v1", options.likes === undefined ? likes : options.likes],
    ["spotify:artist-credits:v1", options.credits === undefined ? credits : options.credits],
  ]);
  const response = await worker.fetch(new Request("https://example.org/api/now-playing"), {
    ASSETS: { fetch: async () => new Response() },
    CURRENT: {
      get: async (key: string) => {
        reads.push(key);
        if (options.fail && enrichmentKeys.has(key)) {
          throw new Error("KV unavailable");
        }
        return entries.get(key) ?? null;
      },
      put: async () => {
        throw new Error("Playback reads must not write");
      },
    },
  });
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const body: unknown = await response.json();
  return { body, reads: reads.filter((key) => enrichmentKeys.has(key)).sort() };
}

const plain = (playing: typeof track, service = "Spotify") => ({
  service,
  state: "playing",
  track: playing,
});

it("links a playing liked Spotify track with one read per index", async () => {
  const { body, reads } = await read({});
  expect(body).toEqual({
    service: "Spotify",
    state: "playing",
    track: {
      ...track,
      albumRef: { service: "spotify", id: id(90) },
      artistRefs: [
        { service: "spotify", id: id(50), name: "Artist" },
        { service: "spotify", id: id(51), name: "Guest" },
      ],
    },
  });
  expect(reads).toEqual(["spotify:artist-credits:v1", "spotify:likes:v1"]);
});

it.each([
  ["an Apple source", { ...track }, "Apple Music"],
  ["an Apple link", { ...track, url: "https://music.apple.com/za/song/1" }, "Spotify"],
  ["another source", { ...track, url: `${url(1)}?si=share` }, "Spotify"],
] as const)("leaves %s unchanged without extra reads", async (_, playing, service) => {
  const { body, reads } = await read({ track: playing, service });
  expect(body).toEqual(plain(playing, service));
  expect(reads).toEqual([]);
});

it("does not read likes without a track", async () => {
  const { reads } = await read({ track: null });
  expect(reads).toEqual([]);
});

it("does not read likes for a hidden track", async () => {
  const { body, reads } = await read({
    hidden: { tracks: [`spotify:track:${id(1)}`], artists: [], albums: [] },
  });
  expect(body).toEqual({ state: "idle", track: null });
  expect(reads).toEqual([]);
});

it("omits artist refs when an individual artist is hidden", async () => {
  const { body } = await read({ hidden: { tracks: [], artists: ["Guest"], albums: [] } });
  expect(body).not.toHaveProperty("track.artistRefs");
});

it("links the album of an unliked track that shares an artist with a liked album", async () => {
  const { body } = await read({ track: { ...track, url: url(2), artist: "Guest" } });
  expect(body).toHaveProperty("track.albumRef", { service: "spotify", id: id(90) });
  expect(body).not.toHaveProperty("track.artistRefs");
});

it.each([
  ["an unliked track by another artist", { track: { ...track, url: url(2), artist: "Stranger" } }],
  ["missing likes", { likes: null }],
  ["missing credits", { credits: null }],
  ["malformed likes", { likes: "{" }],
  ["failing reads", { fail: true }],
])("stays plain with %s", async (_, options) => {
  const { body } = await read(options);
  expect(body).toEqual(plain("track" in options ? options.track : track));
});
