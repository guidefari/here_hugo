import { Effect, Schema } from "effect";
import { expect, it } from "vitest";
import { BandcampPlay } from "../../../packages/spotify-api/bandcamp";
import { bandcampLabelsKey } from "./bandcamp-labels";
import { playedLabelItems, playedLabels, rememberPlayedLabel } from "./bandcamp-played-labels";

const uri = "bandcamp:track:3899650420";
const track = {
  trackId: "3899650420",
  title: "The Shape You're In",
  artist: "Art Feynman",
  album: "The Shape You're In",
  url: "https://artfeynman.bandcamp.com/track/the-shape-youre-in",
  artId: null,
  durationMs: 396_656,
  startedAt: Date.UTC(2026, 11, 22),
  listenedMs: 200_000,
};
const decode = Schema.decodeUnknownSync(BandcampPlay);
const played = (label: { id: string; name: string } | null) => decode({ ...track, label });
const western = { id: "4238698608", name: "Western Vinyl" };

function memory() {
  const entries = new Map<string, string>();
  const writes: Array<string> = [];
  return {
    entries,
    writes,
    get: async (key: string) => entries.get(key) ?? null,
    put: async (key: string, value: string) => {
      writes.push(key);
      entries.set(key, value);
    },
  };
}
const remember = (store: ReturnType<typeof memory>, play: BandcampPlay) =>
  Effect.runPromise(rememberPlayedLabel(store, play, 1));
const labels = (store: ReturnType<typeof memory>) => Effect.runPromise(playedLabels(store, [uri]));

it("credits the label Bandcamp links to, and saves it once", async () => {
  const store = memory();
  await remember(store, played(western));
  await remember(store, played(western));
  expect([...(await labels(store))]).toEqual([[uri, "Western Vinyl"]]);
  expect(store.writes).toHaveLength(1);
});

it("claims no label until a reviewed source names one", async () => {
  const store = memory();
  const play = played(null);
  await remember(store, play);
  expect((await labels(store)).size).toBe(0);
  const { url, title, artist } = play;
  store.entries.set(
    bandcampLabelsKey,
    JSON.stringify({
      rows: [
        {
          url,
          title,
          artist,
          image: null,
          source: url,
          quote: "Out on Western Vinyl",
          checked: 1,
          status: "label",
          label: "Western Vinyl",
        },
      ],
    }),
  );
  expect((await labels(store)).get(uri)).toBe("Western Vinyl");
});

it("leaves plays from an older extension alone", async () => {
  const store = memory();
  await remember(store, decode(track));
  expect(store.writes).toEqual([]);
});

it("counts plays only towards labels already in the library", async () => {
  const store = memory();
  await remember(store, played(western));
  expect(await playedLabelItems(store, [{ label: "Warp" }])).toEqual([]);
  expect(await playedLabelItems(store, [{ label: "western vinyl" }])).toMatchObject([
    { label: "Western Vinyl", artist: "Art Feynman" },
  ]);
});

it("still lists plays when the labels can't be read", async () => {
  const store = memory();
  store.entries.set("bandcamp:played-labels:v1", "broken");
  expect((await labels(store)).size).toBe(0);
});
