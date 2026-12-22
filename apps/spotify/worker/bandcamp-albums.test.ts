import { Effect, Schema } from "effect";
import { expect, it } from "vitest";
import { BandcampPlay } from "../../../packages/spotify-api/bandcamp";
import { bandcampAlbumUrl, rememberPlayedAlbum } from "./bandcamp-albums";

const albumUrl = "https://aleksiperala.bandcamp.com/album/halcyon-4";
const decode = Schema.decodeUnknownSync(BandcampPlay);
const track = {
  trackId: "3528096117",
  title: "FI3AC2614401",
  artist: "Aleksi Perälä",
  album: "HALCYON 4",
  url: "https://aleksiperala.bandcamp.com/track/fi3ac2614401",
  artId: null,
  durationMs: 396_656,
  startedAt: Date.UTC(2026, 11, 22),
  listenedMs: 200_000,
};
const nothingHidden = { artists: [], tracks: [], albums: [] };

function memory() {
  const entries = new Map<string, string>();
  const writes: Array<string> = [];
  return {
    writes,
    get: async (key: string) => entries.get(key) ?? null,
    put: async (key: string, value: string) => {
      writes.push(key);
      entries.set(key, value);
    },
  };
}
const remember = (store: ReturnType<typeof memory>, play: BandcampPlay) =>
  Effect.runPromise(rememberPlayedAlbum(store, play));
const find = (
  store: ReturnType<typeof memory>,
  title: string,
  artists: ReadonlyArray<string>,
  hidden: Parameters<typeof bandcampAlbumUrl>[2]["hidden"] = nothingHidden,
) => Effect.runPromise(bandcampAlbumUrl(store, undefined, { title, artists, hidden }));

it("links an album played on Bandcamp, once, whatever the accents and case", async () => {
  const store = memory();
  await remember(store, decode({ ...track, albumUrl }));
  await remember(store, decode({ ...track, albumUrl }));
  expect(store.writes).toHaveLength(1);
  expect(await find(store, "Halcyon 4", ["Aleksi Perala"])).toBe(albumUrl);
});

it("matches one artist of a joint release", async () => {
  const store = memory();
  await remember(store, decode({ ...track, artist: "Aleksi Perälä & Guest", albumUrl }));
  expect(await find(store, "HALCYON 4", ["Aleksi Perälä"])).toBe(albumUrl);
});

it("never links the same title by someone else, or another title", async () => {
  const store = memory();
  await remember(store, decode({ ...track, albumUrl }));
  expect(await find(store, "HALCYON 4", ["Someone Else"])).toBeNull();
  expect(await find(store, "HALCYON 2", ["Aleksi Perälä"])).toBeNull();
  expect(await find(store, "!!!", ["Aleksi Perälä"])).toBeNull();
});

it("keeps hidden albums hidden", async () => {
  const store = memory();
  await remember(store, decode({ ...track, albumUrl }));
  const albums = [{ artist: track.artist, album: track.album }];
  expect(
    await find(store, "HALCYON 4", ["Aleksi Perälä"], { ...nothingHidden, albums }),
  ).toBeNull();
});

it("accepts plays without an album page and refuses a link that is not one", async () => {
  const store = memory();
  await remember(store, decode(track));
  expect(store.writes).toHaveLength(0);
  expect(() => decode({ ...track, albumUrl: track.url })).toThrow();
  expect(() => decode({ ...track, albumUrl: "http://example.org/album/x" })).toThrow();
});
