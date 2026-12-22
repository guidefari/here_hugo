import { HtmlServer } from "@effect/ui/html";
import { Story } from "@effect/ui/testing";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { AlbumView } from "./AlbumView";
import { readAlbum } from "./album-client";
import { AlbumTarget, LibraryAlbumPage } from "../shared/library-album";
import { LoadAlbum, Message, Room } from "./room";
import type { Model } from "./room";
import { albumHref, albumTarget, parseRoute } from "./route";
import { SavedView } from "./SavedView";

const id = "0123456789ABCDEFGHIJKL";
const target = AlbumTarget.make({ service: "spotify", id });
const item = {
  title: "Saved song",
  artist: "Earth, Wind & Fire",
  album: "Specific edition",
  url: `https://open.spotify.com/track/${id}`,
  savedAt: Date.parse("2026-12-01T00:00:00Z"),
  albumRef: target,
};
const page = LibraryAlbumPage.make({
  ...target,
  title: item.album,
  credits: [item.artist],
  url: `https://open.spotify.com/album/${id}`,
  image: null,
  revision: "0".repeat(64),
  total: 21,
  offset: 0,
  items: [item],
  nextOffset: 20,
});

afterEach(() => vi.unstubAllGlobals());

async function initial(hash = albumHref(target) ?? "") {
  vi.stubGlobal("location", new URL(`https://example.org/${hash}`));
  const rendered = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!rendered.model) {
    throw Error("Missing model");
  }
  return { ...rendered, model: { ...rendered.model, creditNames: ["Earth, Wind & Fire"] } };
}

async function render(model: typeof Model.Type, saved = false) {
  const fixture = Room.make({
    init: () => model,
    update: ($) => $.model,
    view: (h, m) => (saved ? SavedView(h, m) : AlbumView(h, m)),
  });
  return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
}

it("parses only a single verified Spotify release reference, separately from charts", () => {
  expect(albumTarget(albumHref(target) ?? "")).toEqual(target);
  expect(albumTarget(`#/album?service=spotify&id=%30${id.slice(1)}`)).toEqual(target);
  for (const hash of [
    "#/album?id=%ZZ",
    `#/album?service=tidal&id=${id}`,
    `#/album?service=spotify&id=${id}&id=${id}`,
    `#/albums?service=spotify&id=${id}`,
  ]) {
    expect(albumTarget(hash)).toBeNull();
  }
  expect(albumHref({ service: "spotify", id: `${id}&evil=1` })).toBeNull();
  expect(albumHref({ service: "spotify", id: "https://evil.org" })).toBeNull();
  expect(parseRoute("#/album", new Date()).view).toBe("album");
  expect(parseRoute("#/albums", new Date()).view).toBe("albums");
});

it("renders a distinct native album link only for saved Spotify tracks with a reference", async () => {
  const { model } = await initial("#/saved");
  const saved = { items: [item], artwork: {}, nextCursor: null };
  const html = await render({ ...model, saved }, true);
  expect(html).toContain(`href="#/recording?id=${id}"`);
  expect(html).toContain(`href="#/album?service=spotify&amp;id=${id}"`);
  expect(html).toContain(`href="${item.url}"`);
  expect(html).toContain("Earth, Wind &amp; Fire");
  expect(html).toContain('aria-label="Saved 1 Dec 2026"');
  const missing = await render(
    {
      ...model,
      saved: { ...saved, items: [{ ...item, albumRef: null }] },
    },
    true,
  );
  expect(missing).not.toContain('href="#/album');
  expect(missing).toContain(item.album);
  expect(
    await render(
      {
        ...model,
        saved,
        savedFilter: { ...model.savedFilter, kind: "album" },
      },
      true,
    ),
  ).not.toContain('href="#/album');
});

it("shows exact stored credits, saved-only scope, provider and recording links without ordinals or invented art", async () => {
  const { model } = await initial();
  const html = await render({ ...model, album: page, albumStatus: "ready" });
  expect(html).toContain(`<h1>${page.title}</h1>`);
  expect(html).toContain("Saved song credits");
  expect(html).toContain(
    '<li><a href="#/credit?artist=Earth%2C+Wind+%26+Fire">Earth, Wind &amp; Fire</a></li>',
  );
  expect(html).toContain("21 saved songs from this edition");
  expect(html).toContain("not the full album tracklist");
  expect(html).toContain(`href="${page.url}"`);
  expect(html).toContain(`href="#/recording?id=${id}"`);
  expect(html).toContain("Load more saved songs");
  expect(html).not.toContain("log-lead");
  expect(html).not.toContain("<img");
  expect(html).not.toContain('href="#/album');
});

it("reuses only safe known saved-song artwork from the exact edition for the heading and rows", async () => {
  const { model } = await initial();
  const image = `https://i.scdn.co/image/${"a".repeat(40)}`;
  for (const key of [item.url, `spotify:track:${id}`]) {
    const html = await render({
      ...model,
      album: page,
      albumStatus: "ready",
      saved: { items: [item], artwork: { [key]: image }, nextCursor: null },
    });
    expect(html.match(new RegExp(`src="${image}"`, "g"))).toHaveLength(2);
  }
  for (const source of [
    { ...item, albumRef: { ...target, id: "b".repeat(22) } },
    { ...item, albumRef: null },
  ]) {
    const html = await render({
      ...model,
      album: page,
      albumStatus: "ready",
      saved: { items: [source], artwork: { [item.url]: image }, nextCursor: null },
    });
    expect(html).not.toContain("<img");
    expect(html).not.toContain(image);
  }
  const unsafe = await render({
    ...model,
    album: page,
    albumStatus: "ready",
    saved: {
      items: [item],
      artwork: { [item.url]: `https://i.scdn.co.evil.org/image/${"a".repeat(40)}` },
      nextCursor: null,
    },
  });
  expect(unsafe).not.toContain("<img");
});

it("distinguishes loading, malformed links, missing saves, cache unready and read failure with retry", async () => {
  expect((await initial()).html).toContain("Loading album");
  expect((await initial("#/album?id=bad")).html).toContain("album link is unavailable");
  const { model } = await initial();
  for (const { status, copy } of [
    { status: 404, copy: "no available saved songs" },
    { status: 503, copy: "cache isn’t ready" },
  ]) {
    const result = await Effect.runPromise(
      readAlbum(target, 0, async () => new Response(null, { status })),
    );
    expect(result.status).not.toBe("ready");
    if (result.status === "changed") {
      throw Error("Unexpected library revision change");
    }
    const html = await render({ ...model, albumStatus: result.status });
    expect(html).toContain(copy);
    expect(html).toContain("Retry");
  }
  expect(await render({ ...model, albumStatus: "failed" })).toContain("Couldn’t load saved songs");
});

it("validates response target, offsets, JSON and status while keeping failure categories distinct", async () => {
  const result = await Effect.runPromise(
    readAlbum(target, 0, async (input, options) => {
      expect(input).toBe(`/api/listening/library/album?service=spotify&id=${id}&offset=0`);
      expect(options?.cache).toBe("no-store");
      expect(options?.signal).toBeInstanceOf(AbortSignal);
      return Response.json(page);
    }),
  );
  expect(result).toEqual({ status: "ready", page });
  for (const response of [
    Response.json({ ...page, id: "a".repeat(22) }),
    Response.json({ ...page, offset: 20 }),
    Response.json({ ...page, nextOffset: 1 }),
    Response.json({}),
  ]) {
    expect(
      (await Effect.runPromise(Effect.result(readAlbum(target, 0, async () => response))))._tag,
    ).toBe("Failure");
  }
  const status = await Effect.runPromise(
    Effect.flip(readAlbum(target, 0, async () => new Response(null, { status: 500 }))),
  );
  expect(status._tag).toBe("AlbumStatusFailed");
  const transport = await Effect.runPromise(
    Effect.flip(
      readAlbum(target, 0, async () => {
        throw Error("offline");
      }),
    ),
  );
  expect(transport._tag).toBe("AlbumTransportFailed");
});

it("sends the public revision for append reads and treats conflicts as changed", async () => {
  const result = await Effect.runPromise(
    readAlbum(
      target,
      20,
      async (input) => {
        expect(String(input)).toBe(
          `/api/listening/library/album?service=spotify&id=${id}&offset=20&revision=${page.revision}`,
        );
        return new Response(null, { status: 409 });
      },
      page.revision,
    ),
  );
  expect(result).toEqual({ status: "changed" });
  const mismatch = await Effect.runPromise(
    Effect.result(
      readAlbum(
        target,
        20,
        async () =>
          Response.json({ ...page, offset: 20, revision: "1".repeat(64), nextOffset: null }),
        page.revision,
      ),
    ),
  );
  expect(mismatch._tag).toBe("Failure");
});

it("clears a conflicting edition and restarts at zero under a fresh request generation", async () => {
  const { model } = await initial();
  const story = Story.start(App, {});
  story.given({ ...model, album: page, albumStatus: "ready" });
  story
    .send(Message.MoreAlbum())
    .expectExact(LoadAlbum.make({ target, request: 1, offset: 20, revision: page.revision }));
  const staleRequest = story.model.albumRequest;
  story
    .resolve(
      LoadAlbum,
      Message.ReceivedAlbum({
        target,
        request: staleRequest,
        offset: 20,
        result: { status: "changed" },
      }),
    )
    .expectExact(LoadAlbum.make({ target, request: 2, offset: 0 }));
  expect(story.model.album).toBeNull();
  expect(await render(story.model)).not.toContain(item.title);
  story.keepPending(LoadAlbum).send(
    Message.ReceivedAlbum({
      target,
      request: staleRequest,
      offset: 20,
      result: { status: "ready", page: { ...page, offset: 20, nextOffset: null } },
    }),
  );
  expect(story.model.album).toBeNull();
  const refreshed = {
    ...page,
    revision: "1".repeat(64),
    total: 19,
    nextOffset: null,
    items: [{ ...item, title: "New visible song" }],
  };
  story.resolve(
    LoadAlbum,
    Message.ReceivedAlbum({
      target,
      request: story.model.albumRequest,
      offset: 0,
      result: { status: "ready", page: refreshed },
    }),
  );
  const html = await render(story.model);
  expect(html).toContain("19 saved songs from this edition");
  expect(html).toContain("New visible song");
  expect(html).not.toContain(`>${item.title}</a>`);
});

it("clears unavailable or unready rows and retries from zero, while network failures retry the same revision", async () => {
  const { model } = await initial();
  const clearedStatuses: Array<"unavailable" | "syncing"> = ["unavailable", "syncing"];
  for (const status of clearedStatuses) {
    const story = Story.start(App, {});
    story.given({ ...model, album: page, albumStatus: "ready" });
    story.send(Message.MoreAlbum()).resolve(
      LoadAlbum,
      Message.ReceivedAlbum({
        target,
        request: story.model.albumRequest,
        offset: 20,
        result: { status },
      }),
    );
    expect(story.model.album).toBeNull();
    expect(await render(story.model)).not.toContain(`>${item.title}</a>`);
    story.send(Message.RetryAlbum()).expectExact(LoadAlbum.make({ target, request: 2, offset: 0 }));
  }
  const story = Story.start(App, {});
  story.given({ ...model, album: page, albumStatus: "ready" });
  story.send(Message.MoreAlbum()).resolve(
    LoadAlbum,
    Message.ReceivedAlbum({
      target,
      request: story.model.albumRequest,
      offset: 20,
      result: { status: "failed" },
    }),
  );
  expect(await render(story.model)).toContain(`>${item.title}</a>`);
  story
    .send(Message.RetryAlbum())
    .expectExact(LoadAlbum.make({ target, request: 2, offset: 20, revision: page.revision }));
});

it("appends paging only to its active request and ignores stale navigation responses", async () => {
  const { model } = await initial();
  const story = Story.start(App, {});
  story.given({ ...model, album: page, albumStatus: "ready" });
  story.send(Message.MoreAlbum());
  for (const pending of story.pending) {
    story.keepPending(pending.command);
  }
  expect(story.model.albumStatus).toBe("loading");
  const request = story.model.albumRequest;
  const next = { ...page, offset: 20, nextOffset: null, items: [{ ...item, title: "Last save" }] };
  story.send(
    Message.ReceivedAlbum({ target, request, offset: 20, result: { status: "ready", page: next } }),
  );
  expect(story.model.album?.items.map((song) => song.title)).toEqual(["Saved song", "Last save"]);
  story.send(
    Message.Navigated({
      view: "album",
      notFound: false,
      month: model.month,
      day: model.day,
      id: null,
      labelName: null,
      albumTarget: { service: "spotify", id: "a".repeat(22) },
      artistTarget: null,
      creditTarget: null,
    }),
  );
  for (const pending of story.pending) {
    story.keepPending(pending.command);
  }
  story.send(
    Message.ReceivedAlbum({ target, request, offset: 20, result: { status: "ready", page: next } }),
  );
  expect(story.model.album).toBeNull();
  expect(story.model.albumStatus).toBe("loading");
  story.send(
    Message.Navigated({
      view: "album",
      notFound: false,
      month: model.month,
      day: model.day,
      id: null,
      labelName: null,
      albumTarget: target,
      artistTarget: null,
      creditTarget: null,
    }),
  );
  for (const pending of story.pending) {
    story.keepPending(pending.command);
  }
  story.send(
    Message.ReceivedAlbum({ target, request, offset: 0, result: { status: "ready", page } }),
  );
  expect(await render(story.model)).toContain("Loading album");
  story.send(
    Message.ReceivedAlbum({
      target,
      request: story.model.albumRequest,
      offset: 0,
      result: { status: "syncing" },
    }),
  );
  expect(await render(story.model)).toContain("cache isn’t ready");
  const failedRequest = story.model.albumRequest;
  story.send(Message.RetryAlbum());
  for (const pending of story.pending) {
    story.keepPending(pending.command);
  }
  expect(story.model.albumRequest).toBe(failedRequest + 1);
  expect(await render(story.model)).toContain("Loading album");
  story.send(
    Message.ReceivedAlbum({
      target,
      request: story.model.albumRequest,
      offset: 0,
      result: { status: "ready", page },
    }),
  );
  expect(await render(story.model)).toContain("21 saved songs from this edition");
});
