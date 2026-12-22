import { Effect, Layer, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { expect, it } from "vitest";
import {
  CommaArtists,
  commaArtistsKey,
  rememberCommaArtists,
} from "../../../packages/spotify-api/comma-artists";
import { nowPlaying, recentPlays } from "../../../packages/spotify-api/spotify";
import { playbackSession } from "../../../packages/spotify-api/token-store";
import { poll } from "./poll";

const band = "Earth, Wind & Fire";
const spotifyUri = (n: number) => `spotify:track:${String(n).padStart(22, "0")}`;
const track = (...artists: Array<string>) => ({
  uri: spotifyUri(1),
  name: "Song",
  artists: artists.map((name) => ({ name })),
  album: { name: "Album", images: [] },
  external_urls: {},
});

const provider = (body: unknown) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.succeed(HttpClientResponse.fromWeb(request, Response.json(body))),
    ),
  );

const seen = (n: number, artist = band) => ({ uri: spotifyUri(n), artist, album: "Album" });
const entry = (name: string, ...tracks: Array<ReturnType<typeof seen>>) => ({ name, tracks });
const observed = (n: number, name = band) => ({ ...seen(n, name), artists: [name] });

function memory(known?: ReadonlyArray<ReturnType<typeof entry>>, failWrite = false) {
  const values = new Map([
    [
      "grant",
      JSON.stringify({
        clientId: "test",
        access: "access",
        refresh: "refresh",
        expires: Date.now() + 3_600_000,
      }),
    ],
  ]);
  if (known) {
    values.set(commaArtistsKey, JSON.stringify({ names: known }));
  }
  const reads: Array<string> = [];
  const writes: Array<string> = [];
  return {
    values,
    reads,
    writes,
    get: async (key: string) => {
      reads.push(key);
      return values.get(key) ?? null;
    },
    put: async (key: string, value: string) => {
      writes.push(key);
      if (failWrite && key === commaArtistsKey) {
        throw new Error("KV unavailable");
      }
      values.set(key, value);
    },
  };
}

function run(store: ReturnType<typeof memory>, ...artists: Array<string>) {
  const httpClientLayer = provider({
    device: { is_private_session: false },
    is_playing: true,
    currently_playing_type: "track",
    item: track(...artists),
  });
  return poll(store, (session, onArtists) => {
    if (typeof session === "string") {
      throw new Error("Expected a stored session");
    }
    return nowPlaying({ ...session, httpClientLayer }, onArtists);
  });
}

const parseNames = Schema.decodeUnknownSync(Schema.fromJsonString(CommaArtists));
const saved = (store: ReturnType<typeof memory>) => parseNames(store.values.get(commaArtistsKey));

it("persists a polled comma name without changing the playback shape", async () => {
  const tyler = entry("Tyler, The Creator", seen(2, "Tyler, The Creator"));
  const store = memory([tyler]);
  await run(store, band, "Solo");
  expect(saved(store)).toEqual({ names: [tyler, entry(band, seen(1, `${band}, Solo`))] });
  expect(JSON.parse(store.values.get("playback") ?? "null")).toMatchObject({
    track: { artist: `${band}, Solo` },
  });
  expect(store.values.get("playback")).not.toContain("artists");
});

it("does not touch the name set without a comma name", async () => {
  const store = memory();
  await run(store, "Solo", "Guest");
  expect(store.reads).not.toContain(commaArtistsKey);
  expect(store.writes).toEqual(["playback"]);
});

it("does not rewrite a known name on a known track", async () => {
  const store = memory([entry(band, seen(1))]);
  await run(store, band);
  expect(store.reads.filter((key) => key === commaArtistsKey)).toHaveLength(1);
  expect(store.writes).toEqual(["playback"]);
});

it("keeps the poll successful when saving fails", async () => {
  const store = memory(undefined, true);
  await expect(run(store, band)).resolves.toMatchObject({
    track: { uri: spotifyUri(1), title: "Song", artist: band, album: "Album" },
  });
  expect(store.writes).toEqual(["playback", commaArtistsKey]);
  expect(store.values.has("playback")).toBe(true);
});

it("leaves an unreadable set alone", async () => {
  const store = memory();
  store.values.set(commaArtistsKey, "broken");
  await run(store, band);
  expect(store.values.get(commaArtistsKey)).toBe("broken");
});

it("records new tracks for a known name up to five", async () => {
  const store = memory([entry(band, seen(1))]);
  for (let n = 2; n <= 7; n++) {
    await rememberCommaArtists(store, [observed(n)]);
  }
  expect(saved(store)).toEqual({
    names: [entry(band, seen(1), seen(2), seen(3), seen(4), seen(5))],
  });
  expect(store.writes).toHaveLength(4);
});

it("keeps the newest 5000 names", async () => {
  const known = Array.from({ length: 5000 }, (_, n) => entry(`Band, ${n}`, seen(n)));
  const store = memory(known);
  await rememberCommaArtists(store, [observed(1)]);
  expect(saved(store)).toEqual({ names: [...known.slice(1), entry(band, seen(1))] });
});

it("observes individual artists in recently played pages", async () => {
  const session = await playbackSession(memory());
  if (typeof session === "string") {
    throw new Error("Expected a stored session");
  }
  const tracks: Array<unknown> = [];
  const plays = await recentPlays(
    {
      ...session,
      httpClientLayer: provider({
        next: null,
        items: [{ played_at: "2026-12-01T00:00:00.000Z", track: track(band, "Solo") }],
      }),
    },
    undefined,
    { onTrack: (seenTrack) => tracks.push(seenTrack) },
  );
  expect(tracks).toEqual([{ ...seen(1, `${band}, Solo`), artists: [band, "Solo"] }]);
  expect(plays[0]).toMatchObject({ artist: `${band}, Solo` });
  expect(plays[0]).not.toHaveProperty("artists");
});
