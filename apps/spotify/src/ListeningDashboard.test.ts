import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { RecentView } from "./ListeningDashboard";
import { Room } from "./room";
import type { Model } from "./room";

afterEach(() => vi.unstubAllGlobals());

const until = Date.parse("2026-12-20T14:00:00Z");
const id = "0123456789ABCDEFGHIJKL";
const page = {
  until,
  recent: [
    {
      playedAt: until - 60_000,
      uri: `spotify:track:${id}`,
      title: "Timed song",
      artist: "Singer",
      album: "Album",
    },
  ],
  nextCursor: null,
  health: { lastSuccessAt: until, coverageWarningAt: null },
  artwork: {},
  apple: {
    checkedAt: until,
    songs: [
      {
        id: "123",
        title: "Untimed song",
        artist: "Singer",
        album: "Album",
        artwork: null,
        url: "https://music.apple.com/za/song/123",
      },
    ],
  },
};

async function render(
  listening: typeof Model.Type.listening,
  extra: Partial<typeof Model.Type> = {},
) {
  vi.stubGlobal("location", new URL("https://example.org/#/recent"));
  const { model } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!model) {
    throw Error("Missing initial model");
  }
  const fixture = Room.make({
    init: () => ({ ...model, listening, listeningLoading: false, ...extra }),
    update: ($) => $.model,
    view: (h, m) => RecentView(h, m),
  });
  return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
}

it("keeps Apple Music songs in the same log, after the plays, with no invented time", async () => {
  const html = await render(page);
  expect(html.indexOf("Timed song")).toBeLessThan(html.indexOf("Untimed song"));
  expect(html).not.toContain("apple-block");
  expect(html).toContain("Also on Apple Music");
  const apple = html.slice(html.indexOf("Also on Apple Music"));
  expect(apple).toContain("Untimed song");
  expect(apple).not.toContain("<time");
  expect(apple).toContain("Apple Music doesn’t share play times");
});

it("opens recordings from titles without repeated detail or remind text", async () => {
  const html = await render(page);
  expect(html).toContain(`href="#/recording?id=${id}"`);
  expect(html).toContain('href="#/recording?id=apple:123"');
  expect(html).not.toContain("Recording details");
  expect(html).not.toContain(">Remind me<");
});

it("shows delay copy only in the header status, not inside the view", async () => {
  const html = await render({
    ...page,
    health: { lastSuccessAt: until - 3_600_000, coverageWarningAt: null },
  });
  expect(html).not.toContain("Collection delayed");
});

it("reserves rotation and week space while rotation data is still loading", async () => {
  const html = await render(page, { rotation: null });
  expect(html).toContain('class="rotation is-waiting"');
  expect(html).toContain('class="stand-week is-placeholder"');
});

it("shows what is on the deck before the log", async () => {
  const html = await render(page);
  expect(html).toContain('class="stand is-last"');
  expect(html.indexOf("stand-title")).toBeLessThan(html.indexOf("Just played"));
});

it("suggests forgotten albums a shelf at a time and stays quiet without any", async () => {
  expect(await render(page)).toMatch(/aria-hidden="true"[^]*Remember these\?/);
  expect(await render(page, { forgotten: { albums: [] } })).not.toContain("Remember these?");
  const albums = Array.from({ length: 10 }, (_, index) => ({
    title: `Old album ${index}`,
    detail: "Singer",
    uri: null,
    sample: `spotify:track:${id}`,
    plays: 40,
    last: Date.UTC(2022, 4, 31),
  }));
  const first = await render(page, { forgotten: { albums } });
  expect(first).toContain("Remember these?");
  expect(first.match(/>Old album \d<\/a>/g)).toHaveLength(7);
  expect(first).toContain("40 plays");
  expect(first).toContain('href="#/recent?all=forgotten"');
  expect(first).toContain("40 plays · May 2022");
  expect(first).toContain('href="#/credit?artist=Singer&amp;album=Old+album+0"');
  expect(first).toContain(`/api/covers/spotify/track/${id}`);
  const second = await render(page, { forgotten: { albums }, forgottenTurn: 1 });
  expect(second.match(/>Old album \d<\/a>/g)).toEqual([
    ">Old album 7</a>",
    ">Old album 8</a>",
    ">Old album 9</a>",
  ]);
  expect(
    (await render(page, { forgotten: { albums }, forgottenTurn: 2 })).match(/Old album 0/g),
  ).not.toBeNull();
});

it("shows recently saved albums and artists above Remember these? and stays quiet when empty", async () => {
  expect(await render(page)).toMatch(/aria-hidden="true"[^]*Recently saved/);
  expect(
    await render(page, { recentlySaved: { windowDays: 90, albums: [], artists: [] } }),
  ).not.toContain("Recently saved");

  const albums = Array.from({ length: 10 }, (_, index) => ({
    key: `spotify:album:${index}`,
    title: `Saved album ${index}`,
    artist: `Band ${index}`,
    services: ["spotify"] as const,
    savedAlbum: index === 0,
    recentSongs: index === 0 ? 0 : 2,
    totalSongs: 2,
    isNew: true,
    latestAt: Date.UTC(2026, 11, 20),
    dateKind: "saved" as const,
    playsSince: index === 0 ? 0 : 4,
    url: null,
    image: null,
    sample: `spotify:track:${id}`,
  }));
  const artists = [
    {
      key: "artist:band 0",
      name: "Band 0",
      services: ["spotify", "apple_music"] as const,
      recentSongs: 4,
      totalSongs: 4,
      recentAlbums: 2,
      firstEver: true,
      previousSaveAt: null,
      latestAt: Date.UTC(2026, 11, 21),
      dateKind: "saved" as const,
      playsSince: 1,
      url: null,
      image: null,
      sample: `spotify:track:${id}`,
    },
  ];
  const forgotten = {
    albums: [
      {
        title: "Old album 0",
        detail: "Singer",
        uri: null,
        sample: `spotify:track:${id}`,
        plays: 40,
        last: Date.UTC(2022, 4, 31),
      },
    ],
  };

  const html = await render(page, {
    recentlySaved: { windowDays: 90, albums, artists },
    forgotten,
  });
  expect(html.indexOf("Recently saved")).toBeLessThan(html.indexOf("Remember these?"));
  expect(html.match(/>Saved album \d<\/a>/g)).toHaveLength(7);
  expect(html).toContain("Album · 20 Dec");
  expect(html).toContain("2 songs · 20 Dec");
  expect(html).toContain('aria-pressed="true"');
  expect(html).toContain("Show others");
  expect(html).toContain('href="#/saved"');

  const second = await render(page, {
    recentlySaved: { windowDays: 90, albums, artists },
    recentlySavedTurn: 1,
  });
  expect(second.match(/>Saved album \d<\/a>/g)).toEqual([
    ">Saved album 7</a>",
    ">Saved album 8</a>",
    ">Saved album 9</a>",
  ]);

  const artistMode = await render(page, {
    recentlySaved: { windowDays: 90, albums, artists },
    recentlySavedKind: "artists",
  });
  expect(artistMode).toContain(">Band 0</a>");
  expect(artistMode).toContain("First saved · 4 songs");
  expect(artistMode).toContain("Spotify, Apple Music");
});
