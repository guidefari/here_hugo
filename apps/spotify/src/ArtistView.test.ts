import { HtmlServer } from "@effect/ui/html";
import { Story } from "@effect/ui/testing";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { LibraryArtistPage } from "../shared/library-artist";
import { LibraryArtistRef } from "../../../packages/spotify-api/saved-library";
import { App } from "./App";
import { AlbumView } from "./AlbumView";
import { ArtistView } from "./ArtistView";
import { SavedView } from "./SavedView";
import { LoadArtist, Message, Room } from "./room";
import type { Model } from "./room";
import { artistHref, artistTarget, parseRoute } from "./route";
import { currentSection } from "./section";
import { libraryAlbumArtwork } from "./library-artwork";

const id = "0123456789ABCDEFGHIJKL";
const ref = LibraryArtistRef.make({ service: "spotify", id, name: "Earth, Wind & Fire" });
const target = { service: ref.service, id };
const other = { ...ref, id: "b".repeat(22), name: "Echo" };
const homonym = { ...other, id: "c".repeat(22) };
const album = { service: ref.service, id: "a".repeat(22) };
const secondAlbum = { ...album, id: "d".repeat(22) };
const item = {
  title: "Saved song",
  artist: `${ref.name}, Echo, Echo`,
  artistRefs: [ref, other, homonym],
  album: "Shared edition title",
  albumRef: album,
  url: `https://open.spotify.com/track/${id}`,
  savedAt: Date.parse("2026-12-01T00:00:00Z"),
};
const page = LibraryArtistPage.make({
  ...target,
  name: ref.name,
  url: `https://open.spotify.com/artist/${id}`,
  totalSongs: 21,
  albums: [
    { ref: album, title: item.album, savedSongs: 1 },
    { ref: secondAlbum, title: item.album, savedSongs: 2 },
  ],
  collaborators: [
    { ref: other, savedSongs: 3 },
    { ref: homonym, savedSongs: 2 },
  ],
  items: [item],
  revision: "0".repeat(64),
  offset: 0,
  nextOffset: 20,
});
const artistLink = `#/artist?service=spotify&amp;id=${id}`;

const nameLink = (name: string, query: string) => `<a href="#/credit?artist=${query}">${name}</a>`;
const echo = nameLink("Echo", "Echo");
const segments = [nameLink("Earth, Wind &amp; Fire", "Earth%2C+Wind+%26+Fire"), echo, echo].join(
  ", ",
);

afterEach(() => vi.unstubAllGlobals());

async function initial(hash = artistHref(target) ?? "") {
  vi.stubGlobal("location", new URL(`https://example.org/${hash}`));
  const result = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!result.model) {
    throw Error("Missing initial model");
  }
  return { model: { ...result.model, creditNames: [ref.name] }, html: result.html };
}

async function render(model: typeof Model.Type, view: "artist" | "saved" | "album" = "artist") {
  const fixture = Room.make({
    init: () => model,
    update: ($) => $.model,
    view: (h, m) => {
      if (view === "saved") {
        return SavedView(h, m);
      }
      if (view === "album") {
        return AlbumView(h, m);
      }
      return ArtistView(h, m);
    },
  });
  return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
}

it("keeps artist detail targets separate from charts and validates every native href", async () => {
  expect(artistHref(target)).toBe(`#/artist?service=spotify&id=${id}`);
  expect(artistTarget(`#/artist?service=spotify&id=%30${id.slice(1)}`)).toEqual(target);
  for (const hash of [
    "#/artist?id=%ZZ",
    `#/artists?service=spotify&id=${id}`,
    `#/artist?service=spotify&id=${id}&id=${id}`,
    `#/artist?service=tidal&id=${id}`,
  ]) {
    expect(artistTarget(hash)).toBeNull();
  }
  expect(artistHref({ service: "spotify", id: `${id}&evil=1` })).toBeNull();
  expect(artistHref({ service: "spotify", id: "https://evil.org" })).toBeNull();
  expect(parseRoute("#/artist", new Date()).view).toBe("artist");
  expect(parseRoute("#/artists", new Date()).view).toBe("artists");
  expect(currentSection("artist")?.id).toBe("library");
  expect((await initial("#/artist?id=bad")).html).toContain("artist link is unavailable");
  expect((await initial()).html).toContain("Loading artist");
  expect((await initial()).html).toContain('href="#/saved" aria-current="page"');
});

it("shows distinct unavailable, unready and failed states with retry, without claiming unresolved credits are zero", async () => {
  const { model } = await initial();
  const states: Array<{ status: typeof Model.Type.artistStatus; text: string }> = [
    {
      status: "unavailable",
      text: "No available saved songs with confirmed credits for this artist.",
    },
    { status: "syncing", text: "artist credit index isn’t ready" },
    { status: "failed", text: "Couldn’t load this artist’s saved songs." },
  ];
  for (const { status, text } of states) {
    const html = await render({ ...model, artistStatus: status });
    expect(html).toContain(text);
    expect(html).toContain(">Retry</button>");
    expect(html).not.toContain("0 confirmed saved songs");
  }
  const malformed = await render({ ...model, artistTarget: null, artistStatus: "unavailable" });
  expect(malformed).toContain("artist link is unavailable");
  expect(malformed).not.toContain(">Retry</button>");
});

it("links complete confirmed credits in supplied order keeping comma names whole and homonyms apart", async () => {
  const { model } = await initial("#/saved");
  const saved = { items: [item], artwork: {}, nextCursor: null };
  const html = await render({ ...model, saved }, "saved");
  expect(html).toContain(
    `href="${artistLink}">Earth, Wind &amp; Fire</a>, <a href="#/artist?service=spotify&amp;id=${other.id}">Echo</a>, <a href="#/artist?service=spotify&amp;id=${homonym.id}">Echo</a>`,
  );
  expect(html.match(/>Earth, Wind &amp; Fire<\/a>/g)).toHaveLength(1);
  expect(html).toContain(`href="#/recording?id=${id}"`);
  expect(html).toContain(`href="#/album?service=spotify&amp;id=${album.id}"`);
  expect(html).toContain(`href="${item.url}"`);
  const unresolved = {
    title: item.title,
    artist: item.artist,
    album: item.album,
    albumRef: album,
    url: item.url,
    savedAt: item.savedAt,
  };
  for (const source of [
    unresolved,
    { ...item, artistRefs: [] },
    { ...item, artistRefs: [ref] },
    { ...item, artistRefs: [{ ...ref, id: "bad" }, other, homonym] },
  ]) {
    const plain = await render(
      {
        ...model,
        saved: { ...saved, items: [source] },
      },
      "saved",
    );
    expect(plain).not.toContain('href="#/artist');
    expect(plain).toContain(segments);
  }
  expect(
    await render(
      {
        ...model,
        saved,
        savedFilter: { ...model.savedFilter, kind: "artist" },
      },
      "saved",
    ),
  ).not.toContain('href="#/artist');
});

it("links album header credits only when one confirmed name exactly matches the whole stored string", async () => {
  const { model } = await initial();
  const albumPage = {
    ...album,
    title: item.album,
    credits: [ref.name, item.artist],
    artistRefs: [ref, other, homonym],
    image: null,
    total: 1,
    offset: 0,
    url: `https://open.spotify.com/album/${album.id}`,
    revision: page.revision,
    items: [item],
    nextOffset: null,
  };
  const html = await render({ ...model, album: albumPage, albumStatus: "ready" }, "album");
  expect(html).toContain(`<li><a href="${artistLink}">Earth, Wind &amp; Fire</a></li>`);
  expect(html).toContain(`<li>${segments}</li>`);
  expect(html.split(`href="${artistLink}"`)).toHaveLength(3);
  const ambiguous = await render(
    {
      ...model,
      album: { ...albumPage, artistRefs: [ref, { ...ref, id: other.id }], items: [] },
      albumStatus: "ready",
    },
    "album",
  );
  expect(ambiguous).not.toContain('href="#/artist');
});

it("shows scoped saved songs, distinct edition identities and shared-credit counts without invented artist content", async () => {
  const { model } = await initial();
  const html = await render({ ...model, artist: page, artistStatus: "ready" });
  for (const text of [
    "<h1>Earth, Wind &amp; Fire</h1>",
    "Saved Spotify library",
    "21 confirmed saved songs",
    "2 saved album editions",
    "Only saved songs with confirmed artist credits are included.",
    "1 matching saved song",
    "2 matching saved songs",
    "Also credited with in your saved songs",
    "3 shared saved songs",
    "2 shared saved songs",
    `href="${page.url}"`,
    `href="#/album?service=spotify&amp;id=${secondAlbum.id}"`,
    `href="#/artist?service=spotify&amp;id=${other.id}"`,
    `href="#/artist?service=spotify&amp;id=${homonym.id}"`,
    `href="#/recording?id=${id}"`,
    "Load more saved songs",
  ]) {
    expect(html).toContain(text);
  }
  expect(html.match(/<strong>Shared edition title<\/strong>/g)).toHaveLength(2);
  expect(html).not.toContain("<img");
  expect(html).not.toContain("Biography");
  expect(html).not.toContain("discography");
  expect(html).not.toContain("featured");
  expect(html).not.toContain("log-lead");
});

it("keeps larger edition and collaborator collections reachable behind bounded native disclosures", async () => {
  const { model } = await initial();
  const albums = Array.from({ length: 7 }, (_, index) => ({
    ref: { ...album, id: String(index).padStart(22, "0") },
    title: `Edition ${index}`,
    savedSongs: 1,
  }));
  const collaborators = Array.from({ length: 9 }, (_, index) => ({
    ref: { ...other, id: String(index).padStart(22, "0"), name: `Credit ${index}` },
    savedSongs: 1,
  }));
  const html = await render({
    ...model,
    artist: { ...page, albums, collaborators },
    artistStatus: "ready",
  });
  expect(html).toContain("<summary>Show 1 more saved editions</summary>");
  expect(html).toContain("<summary>Show 1 more shared credits</summary>");
  expect(html).toContain("Edition 6");
  expect(html).toContain("Credit 8");
  expect(html.match(/<details/g)).toHaveLength(2);
});

it("reuses edition covers only from exact known references and safe artwork, never same-title editions", async () => {
  const { model } = await initial();
  const image = `https://i.scdn.co/image/${"a".repeat(40)}`;
  const saved = { items: [item], artwork: { [`spotify:track:${id}`]: image }, nextCursor: null };
  expect(libraryAlbumArtwork(album, saved)).toBe(image);
  expect(libraryAlbumArtwork(secondAlbum, saved)).toBeNull();
  expect(libraryAlbumArtwork(null, saved)).toBeNull();
  expect(
    libraryAlbumArtwork(album, {
      ...saved,
      artwork: { [item.url]: "https://evil.org/image.jpg" },
    }),
  ).toBeNull();
  const html = await render({ ...model, saved, artist: page, artistStatus: "ready" });
  expect(html.match(new RegExp(`src="${image}"`, "g"))).toHaveLength(2);
  const loaded = {
    ...secondAlbum,
    title: item.album,
    credits: [],
    image,
    total: 1,
    offset: 0,
    url: `https://open.spotify.com/album/${secondAlbum.id}`,
    revision: page.revision,
    items: [],
    nextOffset: null,
  };
  expect(libraryAlbumArtwork(secondAlbum, null, loaded)).toBe(image);
  expect(libraryAlbumArtwork(album, null, loaded)).toBeNull();
});

it("uses revision append and retry, clears unavailable data and restarts conflicts under a new generation", async () => {
  const { model } = await initial();
  const story = Story.start(App, {});
  story.given({ ...model, artist: page, artistStatus: "ready" });
  story
    .send(Message.MoreArtist())
    .expectExact(LoadArtist.make({ target, request: 1, offset: 20, revision: page.revision }))
    .resolve(
      LoadArtist,
      Message.ReceivedArtist({
        target,
        request: 1,
        offset: 20,
        result: { status: "failed" },
      }),
    );
  expect(await render(story.model)).toContain(">Saved song</a>");
  story
    .send(Message.RetryArtist())
    .expectExact(LoadArtist.make({ target, request: 2, offset: 20, revision: page.revision }))
    .resolve(
      LoadArtist,
      Message.ReceivedArtist({
        target,
        request: 2,
        offset: 20,
        result: { status: "changed" },
      }),
    )
    .expectExact(LoadArtist.make({ target, request: 3, offset: 0 }));
  expect(await render(story.model)).not.toContain(">Saved song</a>");
  story.keepPending(LoadArtist).send(
    Message.ReceivedArtist({
      target,
      request: 2,
      offset: 20,
      result: { status: "ready", page: { ...page, offset: 20, nextOffset: null } },
    }),
  );
  expect(story.model.artist).toBeNull();
  const refreshed = {
    ...page,
    revision: "1".repeat(64),
    totalSongs: 19,
    nextOffset: null,
    items: [],
  };
  story.resolve(
    LoadArtist,
    Message.ReceivedArtist({
      target,
      request: 3,
      offset: 0,
      result: { status: "ready", page: refreshed },
    }),
  );
  expect(await render(story.model)).toContain("19 confirmed saved songs");
  const clearedStatuses: Array<"unavailable" | "syncing"> = ["unavailable", "syncing"];
  for (const status of clearedStatuses) {
    const clear = Story.start(App, {});
    clear.given({ ...model, artist: page, artistStatus: "ready" });
    clear.send(Message.MoreArtist()).resolve(
      LoadArtist,
      Message.ReceivedArtist({
        target,
        request: 1,
        offset: 20,
        result: { status },
      }),
    );
    expect(await render(clear.model)).not.toContain(">Saved song</a>");
    clear
      .send(Message.RetryArtist())
      .expectExact(LoadArtist.make({ target, request: 2, offset: 0 }));
  }
});

it("appends only the active generation and rejects responses after navigating away and back", async () => {
  const { model } = await initial();
  const story = Story.start(App, {});
  story.given({ ...model, artist: page, artistStatus: "ready" });
  story.send(Message.MoreArtist()).resolve(
    LoadArtist,
    Message.ReceivedArtist({
      target,
      request: 1,
      offset: 20,
      result: {
        status: "ready",
        page: { ...page, offset: 20, nextOffset: null, items: [{ ...item, title: "Last song" }] },
      },
    }),
  );
  expect(await render(story.model)).toContain(">Saved song</a>");
  expect(await render(story.model)).toContain(">Last song</a>");
  story.send(
    Message.Navigated({
      view: "saved",
      notFound: false,
      month: model.month,
      day: model.day,
      id: null,
      labelName: null,
      albumTarget: null,
      artistTarget: null,
      creditTarget: null,
    }),
  );
  for (const pending of story.pending) {
    story.keepPending(pending.command);
  }
  story.send(
    Message.Navigated({
      view: "artist",
      notFound: false,
      month: model.month,
      day: model.day,
      id: null,
      labelName: null,
      albumTarget: null,
      artistTarget: target,
      creditTarget: null,
    }),
  );
  for (const pending of story.pending) {
    story.keepPending(pending.command);
  }
  story.send(
    Message.ReceivedArtist({ target, request: 1, offset: 0, result: { status: "ready", page } }),
  );
  expect(await render(story.model)).toContain("Loading artist");
  expect(await render(story.model)).not.toContain(">Saved song</a>");
});

it("offers a neutral back link that falls back to Saved on artist and album pages", async () => {
  const { model } = await initial();
  for (const view of ["artist", "album"] as const) {
    expect(await render(model, view)).toMatch(
      /<a class="album-back" href="#\/saved" data-back(="")?>Back<\/a>/,
    );
  }
});
