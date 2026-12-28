// @vitest-environment happy-dom
import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { LibraryAlbumRef } from "../../../packages/spotify-api/saved-library";
import { LibraryAlbumPage } from "../shared/library-album";
import { LibraryCreditPage } from "../shared/library-credit";
import { AlbumView } from "./AlbumView";
import { App } from "./App";
import { settleFailedImage } from "./cover-fallback";
import { CreditView } from "./CreditView";
import { EntityView } from "./EntityView";
import { RecentView } from "./ListeningDashboard";
import { sleeve } from "./reminders/controls";
import { Room } from "./room";
import type { Model } from "./room";
import { SavedView } from "./SavedView";
import { Shelf } from "./Shelf";

const id = "0123456789ABCDEFGHIJKL";
const image = `https://i.scdn.co/image/${"a".repeat(40)}`;
const mzstatic = "https://is1-ssl.mzstatic.com/image/thumb/a/b.jpg/300x300bb.jpg";
const bandcamp = "https://f4.bcbits.com/img/a123_10.jpg";
const albumRef = LibraryAlbumRef.make({ service: "spotify", id: "b".repeat(22) });
const until = Date.parse("2026-12-20T14:00:00Z");
const song = {
  title: "Song",
  artist: "Singer",
  album: "Album",
  url: `https://open.spotify.com/track/${id}`,
  savedAt: until,
};

afterEach(() => vi.unstubAllGlobals());

const views = {
  recent: RecentView,
  entities: EntityView,
  saved: SavedView,
  shelf: Shelf,
  album: AlbumView,
  credit: CreditView,
};

async function render(view: keyof typeof views, patch: Partial<typeof Model.Type>) {
  vi.stubGlobal("location", new URL("https://example.org/#/recent"));
  const { model } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!model) {
    throw Error("Missing initial model");
  }
  const fixture = Room.make({
    init: () => ({ ...model, ...patch }),
    update: ($) => $.model,
    view: (h, m) => views[view](h, m),
  });
  return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
}

const sources = (html: string) =>
  [...html.matchAll(/(?:src|srcset)="([^"]*)"/g)].flatMap(([, value = ""]) =>
    value.split(", ").map((entry) => entry.split(" ")[0] ?? ""),
  );

const expectOwnCopies = (html: string) => {
  const found = sources(html);
  expect(found.length).toBeGreaterThan(0);
  for (const source of found) {
    expect(source).toMatch(/^\/(?!\/)/);
  }
};

const rank = (sample: string, artwork: Record<string, string>) => ({
  kind: "albums" as const,
  month: "2026-12",
  items: [{ title: "Album", detail: "Singer", plays: 2, uri: sample, sample, albumRef }],
  artwork,
  total: 1,
  plays: 2,
  earliest: null,
  nextCursor: null,
});

it("renders only our own image copies on listening, chart and saved views", async () => {
  const sample = `spotify:track:${id}`;
  const listening = {
    until,
    recent: [{ playedAt: until - 1, uri: sample, title: "T", artist: "S", album: "A" }],
    nextCursor: null,
    health: { lastSuccessAt: until, coverageWarningAt: null },
    artwork: { [sample]: image },
    apple: {
      checkedAt: until,
      songs: [
        { id: "1", title: "Apple", artist: "S", album: "B", artwork: mzstatic, url: "" },
        { id: "2", title: "Bad", artist: "S", album: "C", artwork: bandcamp, url: "" },
      ],
    },
  };
  expectOwnCopies(await render("recent", { listening, listeningLoading: false }));
  const chart = await render("entities", {
    view: "albums",
    month: "2026-12",
    entities: rank(sample, {}),
  });
  expectOwnCopies(chart);
  expect(chart).toContain(`/api/covers/spotify/album/${albumRef.id}?size=300`);
  expect(chart).toContain(`href="#/album?service=spotify&amp;id=${albumRef.id}"`);
  expectOwnCopies(
    await render("saved", {
      saved: { items: [song], artwork: { [song.url]: image }, nextCursor: null },
    }),
  );
  const shelf = await render("shelf", {
    page: {
      items: [{ ...song, artwork: image, events: 1, hours: 0, endedAt: "2026-12-01" }],
      more: false,
    },
    status: "ready",
  });
  expectOwnCopies(shelf);
});

it("renders only our own image copies on album and credit pages", async () => {
  const album = LibraryAlbumPage.make({
    ...albumRef,
    title: "Album",
    credits: ["Singer"],
    url: `https://open.spotify.com/album/${albumRef.id}`,
    image,
    revision: "0".repeat(64),
    total: 1,
    offset: 0,
    items: [song],
    nextOffset: null,
  });
  expectOwnCopies(await render("album", { album, albumStatus: "ready" }));
  const credit = LibraryCreditPage.make({
    artist: "Singer",
    album: "Album",
    confirmedArtists: [],
    confirmedAlbums: [albumRef],
    history: { plays: 1, first: until, last: until, tracks: [{ ...song, plays: 1, last: until }] },
    savedTotal: 1,
    items: [song],
    revision: "0".repeat(64),
    offset: 0,
    nextOffset: null,
  });
  expectOwnCopies(
    await render("credit", {
      creditTarget: { artist: "Singer", album: "Album" },
      credit,
      creditStatus: "ready",
    }),
  );
});

it("keeps reminder sleeves on our copy and leaves the letter when an image fails", () => {
  const frame = sleeve(image, "Track");
  expect(frame.querySelector("img")?.getAttribute("src")).toBe(
    `/api/covers/image?src=${encodeURIComponent(image)}&size=300`,
  );
  expect(sleeve(bandcamp, "Track").querySelector("img")).toBeNull();
  const broken = document.createElement("img");
  broken.setAttribute("srcset", "/a 300w");
  settleFailedImage(broken);
  expect(broken.hasAttribute("srcset")).toBe(false);
  expect(broken.style.visibility).toBe("");
  settleFailedImage(broken);
  expect(broken.style.visibility).toBe("hidden");
  const logo = document.createElement("span");
  logo.setAttribute("data-image-fallback", "");
  const failedLogo = document.createElement("img");
  failedLogo.setAttribute("srcset", "/logo 300w");
  logo.append(failedLogo);
  settleFailedImage(failedLogo);
  expect(logo.style.visibility).toBe("");
  settleFailedImage(failedLogo);
  expect(logo.style.visibility).toBe("hidden");
});
