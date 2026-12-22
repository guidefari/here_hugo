import { HtmlServer } from "@effect/ui/html";
import { Story } from "@effect/ui/testing";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { LibraryAlbumRef, LibraryArtistRef } from "../../../packages/spotify-api/saved-library";
import { LibraryCreditPage } from "../shared/library-credit";
import { App } from "./App";
import { readCredit } from "./credit-client";
import { CreditView } from "./CreditView";
import { LoadCredit, Message, Room } from "./room";
import type { Model } from "./room";
import { creditHref } from "./route";
import { currentSection } from "./section";

const id = "0123456789ABCDEFGHIJKL";
const target = { artist: "Echo & Co", album: "Record #1" };
const ref = LibraryArtistRef.make({ service: "spotify", id, name: target.artist });
const item = {
  title: "Saved song",
  artist: target.artist,
  album: target.album,
  url: `https://open.spotify.com/track/${id}`,
  savedAt: Date.parse("2026-12-01T00:00:00Z"),
};
const page = LibraryCreditPage.make({
  ...target,
  confirmedArtists: [ref, { ...ref, id: "b".repeat(22) }],
  confirmedAlbums: [{ service: "spotify", id: "c".repeat(22) }],
  history: {
    plays: 4,
    first: Date.parse("2026-01-01T00:00:00Z"),
    last: Date.parse("2026-02-01T00:00:00Z"),
    tracks: [{ ...item, title: "Top song", plays: 4, last: null }],
  },
  savedTotal: 21,
  items: [item],
  revision: "0".repeat(64),
  offset: 0,
  nextOffset: 20,
});
const last = { ...page, offset: 20, nextOffset: null, items: [{ ...item, title: "Last song" }] };

afterEach(() => vi.unstubAllGlobals());

async function initial(hash = creditHref(target.artist, target.album) ?? "") {
  vi.stubGlobal("location", new URL(`https://example.org/${hash}`));
  const result = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!result.model) {
    throw Error("Missing initial model");
  }
  return { model: result.model, html: result.html };
}

async function render(model: typeof Model.Type) {
  const fixture = Room.make({
    init: () => model,
    update: ($) => $.model,
    view: (h, m) => CreditView(h, m),
  });
  return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
}

const receive = (
  request: number,
  offset: number,
  result: Parameters<typeof Message.ReceivedCredit>[0]["result"],
) => Message.ReceivedCredit({ target, request, offset, result });

it("opens artist name pages in the library section with the name-match note", async () => {
  const { html: artistHtml } = await initial(creditHref(target.artist) ?? "");
  expect(artistHtml).toContain("Name match: songs credited exactly as “Echo &amp; Co”.");
  const { model, html } = await initial();
  expect(currentSection("credit")?.id).toBe("library");
  expect(model.creditTarget).toEqual(target);
  expect(html).toContain("Loading this credit");
  expect(html).toContain("<h1>Record #1</h1>");
  expect(html).not.toContain("Name match");
  expect((await initial("#/credit")).html).toContain("credit link is unavailable");
});

it("shows confirmed homonyms, history, top tracks and saved songs on artist names", async () => {
  const { model } = await initial(creditHref(target.artist) ?? "");
  const html = await render({ ...model, credit: { ...page, album: null }, creditStatus: "ready" });
  for (const text of [
    "<h1>Echo &amp; Co</h1>",
    "2 different Spotify artists",
    `href="#/artist?service=spotify&amp;id=${id}">Confirmed artist 1: Echo &amp; Co</a>`,
    `href="#/album?service=spotify&amp;id=${"c".repeat(22)}">Confirmed album edition</a>`,
    "4 plays · first 1 Jan 2026 · last 1 Feb 2026",
    `href="#/recording?id=${id}">Top song</a>`,
    "21 saved songs",
    "Load more saved songs",
    `src="/api/covers/spotify/track/${id}?size=300"`,
  ]) {
    expect(html).toContain(text);
  }
  const single = await render({
    ...model,
    credit: { ...page, album: null, confirmedArtists: [ref] },
    creditStatus: "ready",
  });
  expect(single).toContain(`href="#/artist?service=spotify&amp;id=${id}">Open artist page</a>`);
});

it("reads like an album page with one merged song list", async () => {
  const { model } = await initial();
  const other = `https://open.spotify.com/track/${"z".repeat(22)}`;
  const html = await render({
    ...model,
    creditStatus: "ready",
    credit: {
      ...page,
      albumCredits: [target.artist, "Guest"],
      history: {
        ...page.history,
        tracks: [
          { ...item, title: "Saved song", plays: 3, last: null },
          { ...item, title: "Played only", url: other, plays: 1, last: null },
        ],
      },
      items: [item, { ...item, title: "Saved only", url: null }],
    },
  });
  for (const text of [
    'class="listening-home library-credit library-album"',
    'class="recording-heading"',
    'class="disc"',
    "<h1>Record #1</h1>",
    `<li><a href="#/credit?artist=Echo+%26+Co">Echo &amp; Co</a></li><li><a href="#/credit?artist=Guest">Guest</a></li>`,
    "21 saved songs · 4 plays",
    "Songs you've saved or played from this album, not the full tracklist.",
    `href="https://open.spotify.com/album/${"c".repeat(22)}" target="_blank"`,
    `src="/api/covers/spotify/album/${"c".repeat(22)}?size=640"`,
    'aria-label="3 plays"',
    'aria-label="Saved 1 Dec 2026"',
    "Load more saved songs",
  ]) {
    expect(html).toContain(text);
  }
  expect(html.match(/<li class="log-row/g)).toHaveLength(3);
  expect(html.match(/>Saved song<\/a>/g)).toHaveLength(1);
  expect(html).not.toContain("Name match");
  expect(html).not.toContain("Listening history");
});

it("takes the album cover from confirmed editions, then saved songs, then plays", async () => {
  const { model } = await initial();
  const from = async (credit: typeof page) =>
    (await render({ ...model, credit, creditStatus: "ready" })).match(
      /src="(\/api\/covers\/[^"?]+)\?size=640"/,
    )?.[1];
  const albumRef = LibraryAlbumRef.make({ service: "spotify", id: "d".repeat(22) });
  const unconfirmed = { ...page, confirmedAlbums: [] };
  expect(await from({ ...page, items: [{ ...item, albumRef }] })).toBe(
    `/api/covers/spotify/album/${"c".repeat(22)}`,
  );
  expect(await from({ ...unconfirmed, items: [{ ...item, albumRef }] })).toBe(
    `/api/covers/spotify/album/${"d".repeat(22)}`,
  );
  expect(await from({ ...unconfirmed, items: [] })).toBe(`/api/covers/spotify/track/${id}`);
});

it("separates an empty credit from unavailable data", async () => {
  const { model } = await initial();
  const history = { plays: 0, first: null, last: null, tracks: [] };
  const empty = await render({
    ...model,
    creditStatus: "ready",
    credit: { ...page, history, savedTotal: 0, items: [], nextOffset: null },
  });
  expect(empty).toContain("No saved songs or timed plays are credited exactly this way.");
  for (const status of ["unavailable", "syncing", "failed"] as const) {
    const html = await render({ ...model, creditStatus: status });
    expect(html).toContain(">Retry</button>");
    expect(html).not.toContain("0 saved");
    expect(html).not.toContain("No saved songs");
    expect(html).not.toContain("0 plays");
  }
});

it("pages with the revision, restarts on conflict and ignores stale responses", async () => {
  const { model } = await initial();
  const story = Story.start(App, {});
  story.given({ ...model, credit: page, creditStatus: "ready" });
  story
    .send(Message.MoreCredit())
    .expectExact(LoadCredit.make({ target, request: 1, offset: 20, revision: page.revision }))
    .resolve(LoadCredit, receive(1, 20, { status: "ready", page: last }));
  expect(story.model.credit?.items.map((song) => song.title)).toEqual(["Saved song", "Last song"]);
  story.given({ ...model, credit: page, creditStatus: "ready", creditRequest: 1 });
  story
    .send(Message.MoreCredit())
    .resolve(LoadCredit, receive(2, 20, { status: "changed" }))
    .expectExact(LoadCredit.make({ target, request: 3, offset: 0 }));
  expect(story.model.credit).toBeNull();
  story.keepPending(LoadCredit).send(receive(2, 20, { status: "ready", page: last }));
  expect(story.model.credit).toBeNull();
});

it("sends the exact credit and rejects a page for another one", async () => {
  const urls: Array<string> = [];
  const send = (status: number, body: typeof LibraryCreditPage.Type) => async (input: unknown) => {
    urls.push(String(input));
    return Response.json(body, { status });
  };
  const read = (status: number, body = page) =>
    Effect.runPromise(Effect.scoped(readCredit(target, 0, send(status, body))));
  expect(await read(200)).toMatchObject({ status: "ready" });
  expect(urls[0]).toBe(
    "/api/listening/library/credit?artist=Echo+%26+Co&album=Record+%231&offset=0",
  );
  expect(await read(404)).toEqual({ status: "unavailable" });
  expect(await read(409)).toEqual({ status: "changed" });
  await expect(read(200, { ...page, album: null })).rejects.toThrow();
});
