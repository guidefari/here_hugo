import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { TimelineView } from "./TimelineView";
import { Room } from "./room";
import { App } from "./App";
import { TimelinePage } from "../shared/timeline";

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

it("renders Apple repeats under an observation label without adding plays or assigning times", async () => {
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
  expect(initial).toContain("Loading timeline");
  if (!model) {
    throw Error("Missing initial model");
  }
  const Fixture = Room.make({
    init: () => ({ ...model, timeline, timelineStatus: "ready" }),
    update: ($) => $.model,
    view: (h, m) => TimelineView(h, m),
  });
  const { html } = await Effect.runPromise(HtmlServer.renderToHtml(Fixture, {}));
  expect(html).toContain("1 timestamped play shown");
  expect(html).toContain("Observed 09:00");
  expect(html).toContain("after a gap");
  expect(html.match(/>Repeat</g)).toHaveLength(2);
  expect(html.match(/href="#\/recording\?id=apple:123"/g)).toHaveLength(2);
  expect(html).toContain(`href="${song.url}"`);
  expect(html.match(/<time /g)).toHaveLength(1);
  expect(html).toContain("Last.fm");
  expect(html).toContain("Load earlier entries");
  expect(html).toContain("#/timeline?day=2026-03-07");
});
