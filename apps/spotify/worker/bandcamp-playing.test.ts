import { Effect, Schema } from "effect";
import { expect, it } from "vitest";
import { BandcampNowPlaying, BandcampTrack } from "../../../packages/spotify-api/bandcamp";
import { visibleListening } from "../../../packages/spotify-api/listening";
import { saveBandcampPlaying } from "./bandcamp-playing";
import worker from "./index";
import { poll } from "./poll";

const spotifyTrack = {
  title: "Learny by ear",
  artist: "Andy Stott",
  album: "2 part screw",
  url: null,
  artwork: "https://i.scdn.co/image/cover",
};
const track = Schema.decodeUnknownSync(BandcampTrack)({
  trackId: "3899650420",
  title: "old grey whistle test",
  artist: "o.ä",
  album: "danks",
  url: "https://danks.bandcamp.com/track/old-grey-whistle-test",
  artId: "3487460978",
  durationMs: 308_060,
});
const minute = 60_000;

function room() {
  const entries = new Map<string, string>([
    ["listening:hidden", JSON.stringify(visibleListening)],
    [
      "grant",
      JSON.stringify({
        access: "a",
        refresh: "r",
        expires: Date.now() + 300_000,
        clientId: "test",
      }),
    ],
  ]);
  const CURRENT = {
    get: async (key: string) => entries.get(key) ?? null,
    put: async (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  const read = async () => {
    const response = await worker.fetch(new Request("https://example.org/api/now-playing"), {
      ASSETS: { fetch: async () => new Response() },
      CURRENT,
    });
    const body: unknown = await response.json();
    return body;
  };
  const spotify = (since: number) =>
    entries.set(
      "playback",
      JSON.stringify({
        service: "Spotify",
        state: "playing",
        track: spotifyTrack,
        observed: Date.now(),
        since,
      }),
    );
  const bandcamp = (since: number, observed = Date.now()) =>
    Effect.runPromise(
      saveBandcampPlaying(
        CURRENT,
        BandcampNowPlaying.make({ state: "playing", since, track }),
        observed,
      ),
    );
  return { entries, CURRENT, read, spotify, bandcamp };
}

it("shows a Bandcamp track with its link and cover, and nothing private", async () => {
  const { bandcamp, read } = room();
  await bandcamp(Date.now() - minute);
  expect(await read()).toEqual({
    service: "Bandcamp",
    state: "playing",
    track: {
      title: track.title,
      artist: track.artist,
      album: track.album,
      url: track.url,
      artwork: "https://f4.bcbits.com/img/a3487460978_2.jpg",
    },
  });
});

it("shows whichever service started most recently", async () => {
  const { bandcamp, read, spotify } = room();
  await bandcamp(Date.now() - 5 * minute);
  spotify(Date.now() - 10 * minute);
  expect(await read()).toMatchObject({ service: "Bandcamp" });
  spotify(Date.now() - minute);
  expect(await read()).toMatchObject({ service: "Spotify" });
});

it("goes back to Spotify when Bandcamp stops or goes quiet", async () => {
  const { bandcamp, CURRENT, read, spotify } = room();
  spotify(Date.now() - 10 * minute);
  await bandcamp(Date.now() - 5 * minute, Date.now() - 151_000);
  expect(await read()).toMatchObject({ service: "Spotify" });
  await bandcamp(Date.now() - 5 * minute);
  expect(await read()).toMatchObject({ service: "Bandcamp" });
  await Effect.runPromise(saveBandcampPlaying(CURRENT, { state: "stopped" }, Date.now()));
  expect(await read()).toMatchObject({ service: "Spotify" });
});

it("keeps a hidden artist off the page", async () => {
  const { bandcamp, entries, read } = room();
  entries.set("listening:hidden", JSON.stringify({ ...visibleListening, artists: [track.artist] }));
  await bandcamp(Date.now());
  expect(await read()).toEqual({ state: "idle", track: null });
});

it("still shows Spotify when the Bandcamp record can't be read", async () => {
  const { entries, read, spotify } = room();
  spotify(Date.now());
  entries.set("playback:bandcamp", "broken");
  expect(await read()).toMatchObject({ service: "Spotify" });
});

it("remembers when Spotify started across tracks, and starts again after a pause", async () => {
  const { CURRENT, entries, spotify } = room();
  const since = Date.now() - 10 * minute;
  const saved = () =>
    Schema.decodeUnknownSync(
      Schema.fromJsonString(
        Schema.Struct({ since: Schema.Number, track: Schema.Struct({ title: Schema.String }) }),
      ),
    )(entries.get("playback"));
  spotify(since);
  await poll(CURRENT, async () => ({
    state: "playing",
    track: { ...spotifyTrack, title: "Next" },
  }));
  expect(saved()).toMatchObject({ since, track: { title: "Next" } });
  await poll(CURRENT, async () => ({ state: "paused", track: spotifyTrack }));
  await poll(CURRENT, async () => ({ state: "playing", track: spotifyTrack }));
  expect(saved().since).toBeGreaterThan(since);
});
