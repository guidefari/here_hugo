import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { RecordingView } from "./RecordingView";
import { Room } from "./room";
import { readRecording } from "./recording-client";
import { recordingHref, recordingId } from "./route";
import { RankList, feedRow } from "./ListeningParts";
import { LogRow } from "./LogRow";
import { SavedView } from "./SavedView";

const id = "0123456789ABCDEFGHIJKL";
const url = `https://open.spotify.com/track/${id}`;
const song = { title: "Repeat", artist: "Singer", album: "Album", url };
const at = new Date(2026, 2, 8, 12).getTime();
const page = {
  title: song.title,
  artist: song.artist,
  image: `https://i.scdn.co/image/${"a".repeat(40)}`,
  editions: [song],
  plays: 3,
  first: at,
  last: at + 86_400_000,
  months: [{ month: "2026-03", plays: 3 }],
  measuredMs: 61_234,
  measured: 1,
  qualified: 0,
  playlists: [{ title: "Rotation", url: `https://open.spotify.com/playlist/${id}` }],
};

afterEach(() => vi.unstubAllGlobals());

async function initial(hash: string) {
  vi.stubGlobal("location", new URL(`https://example.org/${hash}`));
  const { model, html } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!model) {
    throw Error("Missing initial model");
  }
  return { model, html };
}

async function render(response: Response) {
  const { model } = await initial("#/recording?id=apple:123");
  const recording = await Effect.runPromise(
    readRecording("apple:123", async (input) => {
      expect(String(input)).toBe("/api/listening/recording?id=apple%3A123");
      return response;
    }),
  );
  const fixture = Room.make({
    init: () => ({ ...model, recording }),
    update: ($) => $.model,
    view: (h, m) => RecordingView(h, m),
  });
  return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
}

it("accepts only track links and recognized recording IDs", async () => {
  expect(recordingId(recordingHref(url) ?? "")).toBe(id);
  expect(recordingId("#/recording?id=apple%3A123")).toBe("apple:123");
  expect(recordingHref("https://music.apple.com/song/123")).toBe("#/recording?id=apple:123");
  expect(recordingHref("https://music.apple.com/za/album/123")).toBeNull();
  expect(recordingHref(`https://open.spotify.com.evil.org/track/${id}`)).toBeNull();
  expect((await initial("#/recording?id=apple:xx")).html).toContain("recording is unavailable");
  expect((await initial(`#/recording?id=${id}`)).html).toContain("Loading recording");
});

it("preserves provider links beside details in Tracks, Recent and Saved", async () => {
  const { model } = await initial("#/saved");
  const fixture = Room.make({
    init: () => ({
      ...model,
      saved: { items: [{ ...song, savedAt: null }], nextCursor: null, artwork: {} },
    }),
    update: ($) => $.model,
    view: (h, m) =>
      h.div.children(
        RankList(h, {
          kind: "track",
          artwork: {},
          commaNames: [],
          playback: null,
          items: [
            {
              title: song.title,
              detail: song.artist,
              uri: `spotify:track:${id}`,
              plays: 1,
              sample: null,
            },
          ],
        }),
        LogRow(
          h,
          feedRow(
            {
              ...song,
              source: "spotify",
              href: url,
              art: null,
              playedAt: at,
              key: id,
              seen: null,
              batch: null,
            },
            "recent-0",
            [],
          ),
          null,
        ),
        SavedView(h, m),
      ),
  });
  const { html } = await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}));
  expect(html.split(`href="#/recording?id=${id}"`)).toHaveLength(4);
  expect(html.split(`href="${url}"`)).toHaveLength(4);
});

it("links local timeline days while labelling UTC counts and partial listening time", async () => {
  const html = await render(
    Response.json({
      ...page,
      months: [
        { month: "2026-02", plays: 1 },
        { month: "2026-03", plays: 2 },
      ],
    }),
  );
  for (const text of [
    encodeURIComponent(page.image ?? ""),
    url,
    "Rotation",
    "3 plays",
    "#/timeline?day=2026-03-08",
    "#/timeline?day=2026-03-09",
    "Mar 2026",
    "Months in UTC",
    "1 of 3 plays",
    "1 min 1 sec",
    "0 qualifying scrobbles",
  ]) {
    expect(html).toContain(text);
  }
});

it("shows credits only for editions with a confirmed label", async () => {
  const html = await render(
    Response.json({
      ...page,
      editions: [
        { ...song, label: "10k" },
        { ...song, url: "https://music.apple.com/za/song/123" },
      ],
    }),
  );
  expect(html.match(/<p>Label </g)).toHaveLength(1);
  expect(html).toContain('href="#/labels?name=10k"');
});

it("distinguishes missing measurements and playlists from known zeroes", async () => {
  const html = await render(
    Response.json({
      ...page,
      first: null,
      last: null,
      months: [],
      plays: 0,
      image: null,
      measured: null,
      measuredMs: null,
      qualified: null,
      playlists: null,
    }),
  );
  expect(html).toContain("No timed plays yet");
  expect(html).not.toContain("0 plays");
  expect(html).not.toContain("measured over");
  expect(html).toContain("Playlist membership is unavailable");
  expect(html).not.toContain("qualifying scrobbles");
  expect(html).not.toContain("#/timeline?day=");
  expect(await render(Response.json({ ...page, playlists: [] }))).toContain(
    "No matching public playlists",
  );
});

it("offers retry for sync delays and rejects malformed successes", async () => {
  expect(await render(new Response(null, { status: 404 }))).toContain("recording is unavailable");
  const html = await render(new Response(null, { status: 503 }));
  expect(html).toContain("still syncing");
  expect(html).toContain("Retry");
  const result = await Effect.runPromise(
    Effect.result(readRecording(id, async () => Response.json({}))),
  );
  expect(result._tag).toBe("Failure");
});

const spotifyRef = (digit: string) => ({ service: "spotify", id: digit.repeat(22) });
const singer = { ...spotifyRef("5"), name: "Singer" };
const artistLink = `href="#/artist?service=spotify&amp;id=${singer.id}">Singer</a>`;
const albumLink = (digit: string, album: string) =>
  `href="#/album?service=spotify&amp;id=${digit.repeat(22)}">${album}</a>`;

it("links each edition's own credits and the primary album in the heading", async () => {
  const html = await render(
    Response.json({
      ...page,
      primaryAlbum: "Reissue",
      primaryAlbumRef: spotifyRef("2"),
      primaryArtistRefs: [singer],
      editions: [
        { ...song, albumRef: spotifyRef("1"), artistRefs: [singer] },
        { ...song, album: "Reissue", albumRef: spotifyRef("2") },
      ],
    }),
  );
  const [heading = "", editions = ""] = html.split("Editions</h2>");
  expect(heading).toContain(artistLink);
  expect(heading).toContain(albumLink("2", "Reissue"));
  expect(heading).not.toContain(albumLink("1", "Album"));
  expect(editions.split(artistLink)).toHaveLength(2);
  expect(editions).toContain(albumLink("1", "Album"));
  expect(editions).toContain(albumLink("2", "Reissue"));
});

it("links unproven credits and albums to their name pages", async () => {
  const html = await render(
    Response.json({
      ...page,
      editions: [{ ...song, artistRefs: [{ ...singer, name: "Someone Else" }] }],
    }),
  );
  expect(html).not.toContain("#/artist?");
  expect(html).not.toContain("#/album?");
  expect(html).toContain('href="#/credit?artist=Singer">Singer</a>');
  expect(html).toContain(
    '<p class="page-release"><a href="#/credit?artist=Singer&amp;album=Album">Album</a></p>',
  );
});

it("never puts a primary album ref on another edition's label", async () => {
  const html = await render(Response.json({ ...page, primaryAlbumRef: spotifyRef("2") }));
  expect(html).toContain(
    '<p class="page-release"><a href="#/credit?artist=Singer&amp;album=Album">Album</a></p>',
  );
  expect(html).not.toContain("#/album?");
});

it("links confirmed artists on track chart rows", async () => {
  const { model } = await initial("#/saved");
  const ref = { service: "spotify" as const, id: "a".repeat(22), name: song.artist };
  const fixture = Room.make({
    init: () => model,
    update: ($) => $.model,
    view: (h) =>
      RankList(h, {
        kind: "track",
        artwork: {},
        commaNames: [],
        playback: null,
        items: [
          {
            title: song.title,
            detail: song.artist,
            uri: `spotify:track:${id}`,
            plays: 1,
            sample: null,
            artistRefs: [ref],
          },
        ],
      }),
  });
  const { html } = await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}));
  expect(html).toContain(`href="#/artist?service=spotify&amp;id=${ref.id}">${song.artist}</a>`);
  expect(html).toContain(`href="#/recording?id=${id}"`);
});
