import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { TimelineView } from "./TimelineView";
import { Room } from "./room";
import { App } from "./App";
import { TimelinePage } from "../shared/timeline";

const id = (n: number) => String(n).padStart(22, "0");
const day = "2026-03-08";
const song = {
  id: "123",
  title: "Repeat",
  artist: "Singer",
  album: "Album",
  artwork: null,
  url: "https://music.apple.com/za/song/123",
};
const at = Date.parse("2026-03-08T09:00Z");
afterEach(() => {
  vi.unstubAllGlobals();
});

it("lists Apple songs once after the day's plays without adding plays or assigning times", async () => {
  const timeline = TimelinePage.make({
    day,
    zone: "UTC",
    nextCursor: "more",
    coverageWarning: true,
    artwork: {},
    entries: [
      {
        kind: "observation",
        observedAt: at,
        checkedAt: at + 60_000,
        reason: "gap",
        songs: [song, song],
      },
      {
        kind: "play",
        playedAt: at - 60_000,
        uri: "lastfm:test",
        title: "Earlier",
        artist: "Singer",
        album: "Album",
      },
    ],
  });
  vi.stubGlobal("location", new URL(`https://example.org/#/timeline?day=${day}`));
  const { model, html: initial } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  expect(initial).toContain("Loading the day");
  if (!model) {
    throw Error("Missing initial model");
  }
  const Fixture = Room.make({
    init: () => ({ ...model, timeline, timelineStatus: "ready" }),
    update: ($) => $.model,
    view: (h, m) => TimelineView(h, m),
  });
  const { html } = await Effect.runPromise(HtmlServer.renderToHtml(Fixture, {}));
  expect(html).toContain(">Sunday, 8 March 2026</h1>");
  expect(html).toContain("1 play · 2 seen on Apple Music");
  expect(html).toContain("Also on Apple Music");
  expect(html.match(/>Repeat</g)).toHaveLength(1);
  expect(html.match(/href="#\/recording\?id=apple:123"/g)).toHaveLength(1);
  expect(html).toContain(`href="${song.url}"`);
  expect(html.match(/<time /g)).toHaveLength(1);
  expect(html).toContain("Last.fm");
  expect(html.indexOf(">Earlier<")).toBeLessThan(html.indexOf("Also on Apple Music"));
  expect(html).toContain("Apple Music doesn’t share play times");
  expect(html).toContain("Some Spotify plays may be missing");
  expect(html).toContain("Load earlier plays");
  expect(html).toContain("#/timeline?day=2026-03-07");
});

it("links proven artist and album credits on plays and leaves other plays plain", async () => {
  const timeline = TimelinePage.make({
    day,
    zone: "UTC",
    nextCursor: null,
    coverageWarning: false,
    artwork: {},
    entries: [
      {
        kind: "play",
        playedAt: at,
        uri: `spotify:track:${id(1)}`,
        title: "Linked",
        artist: "Artist, Guest",
        album: "Linked album",
        artistRefs: [
          { service: "spotify", id: id(50), name: "Artist" },
          { service: "spotify", id: id(51), name: "Guest" },
        ],
        albumRef: { service: "spotify", id: id(90) },
      },
      {
        kind: "play",
        playedAt: at - 1,
        uri: `spotify:track:${id(2)}`,
        title: "Plain",
        artist: "Solo",
        album: "Plain album",
      },
    ],
  });
  vi.stubGlobal("location", new URL(`https://example.org/#/timeline?day=${day}`));
  const { model } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!model) {
    throw Error("Missing initial model");
  }
  const Fixture = Room.make({
    init: () => ({ ...model, timeline, timelineStatus: "ready" }),
    update: ($) => $.model,
    view: (h, m) => TimelineView(h, m),
  });
  const { html } = await Effect.runPromise(HtmlServer.renderToHtml(Fixture, {}));
  expect(html).toContain(`href="#/artist?service=spotify&amp;id=${id(50)}"`);
  expect(html).toContain(`href="#/artist?service=spotify&amp;id=${id(51)}"`);
  expect(html).toContain(`href="#/album?service=spotify&amp;id=${id(90)}"`);
  expect(html).toContain(`href="#/recording?id=${id(1)}"`);
  expect(html.match(/#\/album\?/g)).toHaveLength(1);
  expect(html.match(/#\/artist\?/g)).toHaveLength(2);
  expect(html).toContain(">Plain album<");
});

it("renders Spotify heard backup spans as approximate without counting them as exact plays", async () => {
  const timeline = TimelinePage.make({
    day,
    zone: "UTC",
    nextCursor: null,
    coverageWarning: false,
    artwork: {},
    entries: [
      {
        kind: "heard",
        observedAt: at + 20 * 60_000,
        checkedAt: at + 22 * 60_000,
        uri: `spotify:track:${id(3)}`,
        title: "Backup Track",
        artist: "Backup Singer",
        album: "Backup Album",
      },
      {
        kind: "play",
        playedAt: at,
        uri: `spotify:track:${id(1)}`,
        title: "Exact Track",
        artist: "Exact Singer",
        album: "Exact Album",
      },
    ],
  });
  vi.stubGlobal("location", new URL(`https://example.org/#/timeline?day=${day}`));
  const { model } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!model) {
    throw Error("Missing initial model");
  }
  const Fixture = Room.make({
    init: () => ({ ...model, timeline, timelineStatus: "ready" }),
    update: ($) => $.model,
    view: (h, m) => TimelineView(h, m),
  });
  const { html } = await Effect.runPromise(HtmlServer.renderToHtml(Fixture, {}));
  expect(html).toContain("1 play · 1 heard");
  expect(html).toContain("heard around 09:20");
  expect(html).toContain(">Backup Track<");
  expect(html).toContain(`href="#/recording?id=${id(3)}"`);
});
