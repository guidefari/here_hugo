import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { PlaybackFeed, readNowPlaying } from "./data";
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

async function render(now: typeof PlaybackFeed.Type) {
  vi.stubGlobal("location", new URL("https://example.org/#/recent"));
  const app = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  const model = app.model;
  if (!model) {
    throw new Error("Missing initial model");
  }
  const fixture = Room.make({
    init: () => ({ ...model, now }),
    update: ($) => $.model,
    view: (h, m) => Playback(h, m),
  });
  return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
}

const title = (html: string) =>
  html.match(/<span class="onair-track"[^>]*>(.*?)<\/span><\/span>/)?.[1] ?? "";

it("links proven artists inside the header title without nesting links", async () => {
  const html = await render(playing({ artistRefs }));
  expect(title(html)).toContain(`href="#/artist?service=spotify&amp;id=${id}">Artist</a>`);
  expect(title(html)).toContain(">Guest</a>");
  expect(html).toContain('title="Title · Artist, Guest"');
  expect(html).toContain("On air");
  expect(html).toContain(`href="${track.url}"`);
  expect(html).not.toMatch(/<a\b(?:(?!<\/a>).)*<a\b/);
});

it("keeps the same plain text without refs", async () => {
  const text = title(await render(playing({}))).replaceAll(/<[^>]*>/g, "");
  expect(text).toBe("Title · Artist, Guest");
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
  );
  expect(html).toContain(" · Bandcamp");
  expect(html).toContain(`href="${url}"`);
});
