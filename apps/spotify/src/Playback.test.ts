import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { PlaybackFeed, readNowPlaying } from "./data";
import { NowView } from "./NowView";
import { Playback } from "./Playback";
import { Room } from "./room";

const id = "0123456789ABCDEFGHIJKL";
const artistRefs = [
  { service: "spotify", id, name: "Artist" },
  { service: "spotify", id: "b".repeat(22), name: "Guest" },
] as const;
const track = {
  title: "Title",
  artist: "Artist, Guest",
  album: "Album",
  url: `https://open.spotify.com/track/${id}`,
  artwork: null,
};
const playing = (extra: { artistRefs?: typeof artistRefs }) =>
  PlaybackFeed.make({ service: "Spotify", state: "playing", track: { ...track, ...extra } });

afterEach(() => vi.unstubAllGlobals());

async function render(now: typeof PlaybackFeed.Type, full = false) {
  vi.stubGlobal("location", new URL("https://example.org/#/recent"));
  const app = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  const model = app.model;
  if (!model) {
    throw new Error("Missing initial model");
  }
  const fixture = Room.make({
    init: () => ({ ...model, now }),
    update: ($) => $.model,
    view: (h, m) => (full ? NowView(h, m) : Playback(h, m)),
  });
  return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
}

const heading = (html: string) => html.match(/<h1[^>]*>(.*?)<\/h1>/)?.[1] ?? "";

it("shows the cover, song and artist in the header as one link to the full screen", async () => {
  const html = await render(playing({ artistRefs }));
  expect(html).toContain('href="#/now"');
  expect(html).toContain(
    'aria-label="Now playing on Spotify: Title by Artist, Guest. Open full screen"',
  );
  expect(html.match(/<a\b/g)).toHaveLength(1);
});

it("links proven artists and the service on the full screen without nesting links", async () => {
  const html = await render(playing({ artistRefs }), true);
  expect(heading(html)).toContain("Title");
  expect(html).toContain(`href="#/artist?service=spotify&amp;id=${id}">Artist</a>`);
  expect(html).toContain(">Guest</a>");
  expect(html).toContain("Now playing on Spotify");
  expect(html).toContain(`href="${track.url}"`);
  expect(html).not.toMatch(/<a\b(?:(?!<\/a>).)*<a\b/);
});

it("offers a way out of the full screen by link and by Escape", async () => {
  const html = await render(playing({}), true);
  expect(html).toMatch(/href="#\/recent"[^>]*aria-keyshortcuts="Escape"/);
});

it("names a song heard on Apple Music without claiming it is playing", async () => {
  const html = await render(
    PlaybackFeed.make({ state: "idle", track: null, recentApple: track }),
    true,
  );
  expect(html).toContain("Recently played on Apple Music");
  expect(html).not.toContain("Now playing");
});

it("stays empty in the header when nothing is known", async () => {
  const html = await render(PlaybackFeed.make({ state: "idle", track: null }));
  expect(html).not.toContain("<a");
});

it("keeps refs when decoding the feed", async () => {
  vi.stubGlobal("fetch", async () => Response.json(playing({ artistRefs })));
  const current = await readNowPlaying();
  expect(current.track?.artistRefs).toEqual(artistRefs);
});

it("names Bandcamp and links to the track there", async () => {
  const url = "https://danks.bandcamp.com/track/old-grey-whistle-test";
  const html = await render(
    PlaybackFeed.make({ service: "Bandcamp", state: "playing", track: { ...track, url } }),
    true,
  );
  expect(html).toContain("Open in Bandcamp");
  expect(html).toContain(`href="${url}"`);
});
