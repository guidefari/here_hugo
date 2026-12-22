// @vitest-environment happy-dom
import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { LibraryArtistRef } from "../../../packages/spotify-api/saved-library";
import { App } from "./App";
import { ArtistCredit } from "./ArtistCredit";
import { albumCreditHref, artistCreditHref, creditParts } from "./credit-links";
import { knownCreditNames, loadCreditNames, readCreditNames } from "./credit-names-client";
import { rankName, trackCredit } from "./history/credit-nodes";
import { RankList } from "./ListeningParts";
import { LogRow } from "./LogRow";
import type { LogRowInput } from "./LogRow";
import { reminderIdentity, reminderKind } from "./reminders/identity";
import { Room } from "./room";
import type { Model } from "./room";
import { creditHref, creditTarget } from "./route";
import { SavedView } from "./SavedView";

const ref = LibraryArtistRef.make({ service: "spotify", id: "a".repeat(22), name: "Echo" });
const row: LogRowInput = {
  id: "row",
  key: "row",
  kind: "track",
  title: "Song",
  href: null,
  art: null,
  credit: "A, B",
  release: "Record",
  commaNames: [],
  source: null,
  time: null,
  lead: null,
  plays: null,
};

const link = (name: string) =>
  `<a href="${(creditHref(name) ?? "").replaceAll("&", "&amp;")}">${name}</a>`;

const links = (node: Element) =>
  [...node.querySelectorAll("a")].map((link) => [link.textContent, link.getAttribute("href")]);

afterEach(() => vi.unstubAllGlobals());

async function initial() {
  vi.stubGlobal("location", new URL("https://example.org/#/saved"));
  const { model } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!model) {
    throw Error("Missing initial model");
  }
  return model;
}

type Draw = Parameters<typeof LogRow>[0];
type Drawn = ReturnType<typeof ArtistCredit | typeof LogRow | typeof RankList | typeof SavedView>;

async function render(draw: (h: Draw) => Drawn) {
  const model = await initial();
  const fixture = Room.make({
    init: () => model,
    update: ($) => $.model,
    view: (h) => h.div.children(draw(h)),
  });
  return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
}

const renderRow = (input: Partial<LogRowInput>) =>
  render((h) => LogRow(h, { ...row, ...input }, null));

async function renderSaved(filter: Partial<typeof Model.Type.savedFilter>, artist: string) {
  const model = await initial();
  return render((h) =>
    SavedView(h, {
      ...model,
      savedFilter: { ...model.savedFilter, ...filter },
      saved: {
        items: [
          {
            title: "Name",
            artist,
            album: "",
            url: "https://tidal.com/browse/album/1",
            savedAt: null,
          },
        ],
        artwork: {},
        nextCursor: null,
      },
    }),
  );
}

it("round-trips exact credit text through the hash", () => {
  for (const [artist, album] of [
    ["Earth, Wind & Fire", null],
    ['"Weird Al" Yankovic', "#1 = 100%? + more"],
    ["Sigur Rós 坂本龍一", "( )"],
    ["A/B#C", "D&album=E"],
  ] as const) {
    expect(creditTarget(creditHref(artist, album) ?? "")).toEqual({ artist, album });
  }
});

it("leaves empty and unknown credits without a link", () => {
  for (const name of ["", "   ", "Unknown", "unknown artist", "Unknown album"]) {
    expect(artistCreditHref(name)).toBeNull();
    expect(albumCreditHref("Singer", name)).toBeNull();
    expect(albumCreditHref(name, "Record")).toBeNull();
  }
});

it("links the whole credit when refs are missing and keeps proven artist links", async () => {
  const fallback = await render((h) => ArtistCredit(h, "A, B", [ref], null));
  expect(fallback).toContain('<a href="#/credit?artist=A%2C+B">A, B</a>');
  const proven = await render((h) => ArtistCredit(h, "Echo", [ref], []));
  expect(proven).toContain(`href="#/artist?service=spotify&amp;id=${ref.id}">Echo</a>`);
  expect(await render((h) => ArtistCredit(h, "Unknown", undefined, []))).not.toContain("<a ");
});

const draw = (credit: string, commaNames: ReadonlyArray<string> | null) =>
  render((h) => ArtistCredit(h, credit, undefined, commaNames));

it("splits Spotify credits into individual artists and keeps comma names whole", async () => {
  expect(await draw("Sjava, A-Reece", [])).toContain(`${link("Sjava")}, ${link("A-Reece")}`);
  const tyler = await draw("Tyler, The Creator, Frank Ocean", ["Tyler, The Creator"]);
  expect(tyler).toContain(`${link("Tyler, The Creator")}, ${link("Frank Ocean")}`);
  expect(await draw("A, B", null)).toContain(link("A, B"));
  expect(await draw("Simon & Garfunkel", null)).toContain(">Simon &amp; Garfunkel</a>");
  const apple = await renderRow({ credit: "A, B", commaNames: null });
  expect(apple).toContain(link("A, B"));
  expect(await renderRow({ commaNames: [] })).toContain(
    'href="#/credit?artist=A%2C+B&amp;album=Record">Record</a>',
  );
});

it("still splits on commas when the comma-name list is unavailable", async () => {
  const failures = [
    async () => new Response(null, { status: 503 }),
    async () => {
      throw new Error("offline");
    },
    async () => Response.json({ names: 1 }),
  ];
  for (const send of failures) {
    await expect(Effect.runPromise(readCreditNames(send))).rejects.toThrow();
  }
  vi.stubGlobal("fetch", failures[0]);
  expect(await loadCreditNames()).toEqual([]);
  expect(creditParts("Sjava, A-Reece", knownCreditNames())).toEqual(["Sjava", "A-Reece"]);
  const names = ["Tyler, The Creator"];
  expect(await Effect.runPromise(readCreditNames(async () => Response.json({ names })))).toEqual(
    names,
  );
});

it("falls back to the album name page only without a proven album", async () => {
  expect(await renderRow({ releaseHref: null })).toContain(
    'href="#/credit?artist=A%2C+B&amp;album=Record">Record</a>',
  );
  const proven = await renderRow({ releaseHref: "#/album?service=spotify&id=x" });
  expect(proven).toContain('href="#/album?service=spotify&amp;id=x">Record</a>');
  expect(proven).not.toContain("album=Record");
  expect(await renderRow({ release: "Unknown album" })).toContain(">Unknown album</span>");
  expect(await renderRow({ kind: "playlist", credit: "Curator", release: "" })).not.toContain(
    "#/credit",
  );
});

it("links artist and track chart rows", async () => {
  const items = [{ title: "A, B", detail: "", uri: null, sample: null, plays: 2 }];
  const artists = await render((h) =>
    RankList(h, { items, artwork: {}, kind: "artist", commaNames: [], playback: null }),
  );
  expect(artists).toContain(`<strong class="log-title">${link("A")}, ${link("B")}</strong>`);
  const tracks = await render((h) =>
    RankList(h, {
      items: [{ title: "Song", detail: "A, B", uri: null, sample: null, plays: 2 }],
      artwork: {},
      kind: "track",
      commaNames: [],
      playback: null,
    }),
  );
  expect(tracks).toContain(`${link("A")}, ${link("B")}`);
});

it("links saved album and artist names on every service and keeps the provider link", async () => {
  for (const service of ["spotify", "tidal", "apple_music", "bandcamp"] as const) {
    const albums = await renderSaved({ service, kind: "album" }, "Singer");
    expect(albums).toContain('href="#/credit?artist=Singer&amp;album=Name">Name</a>');
    expect(albums).toContain('<a href="#/credit?artist=Singer">Singer</a>');
    expect(albums).toContain('href="https://tidal.com/browse/album/1"');
    const artists = await renderSaved({ service, kind: "artist" }, "Name");
    expect(artists).toContain('href="#/credit?artist=Name">Name</a>');
  }
  const playlists = await renderSaved({ service: "tidal", kind: "playlist" }, "Curator");
  expect(playlists).not.toContain("#/credit");
});

it("links credits in the history view without splitting them", () => {
  const uri = "spotify:track:x";
  const line = trackCredit({ uri, title: "Song", artist: "A, B", album: "Record" }, []);
  expect(line.textContent).toBe("A, B · Record");
  expect(links(line)).toEqual([
    ["A", "#/credit?artist=A"],
    ["B", "#/credit?artist=B"],
    ["Record", "#/credit?artist=A%2C+B&album=Record"],
  ]);
  const track = { uri, title: "Song", artist: "A, B", album: "" };
  expect(rankName("", "Artists", track, []).textContent).toBe("A, B");
  expect(rankName("", "Albums", track, []).textContent).toBe("Unknown album · A, B");
  expect(links(rankName("", "Albums", track, []))).toHaveLength(2);
  const scrobble = { ...track, uri: "lastfm:1" };
  expect(links(rankName("", "Artists", scrobble, []))).toHaveLength(1);
  expect(rankName("", "Tracks", track, []).textContent).toBe("Song · A, B");
  const unnamed = { uri, title: "Song", artist: "", album: "Record" };
  expect(trackCredit(unnamed, []).querySelectorAll("a")).toHaveLength(0);
});

it("links reminder artists and albums, never playlist owners", () => {
  const url = "https://open.spotify.com/album/x";
  const album = reminderIdentity({
    kind: reminderKind(url),
    title: "Record",
    artistName: "Singer",
    url,
    newTab: true,
    commaNames: [],
  });
  expect([...album.querySelectorAll("a")].map((link) => link.getAttribute("href"))).toEqual([
    "#/credit?artist=Singer&album=Record",
    "#/credit?artist=Singer",
    url,
  ]);
  expect(album.querySelector("a")?.target).toBe("_blank");
  const playlist = reminderIdentity({
    kind: "playlist",
    title: "Mix",
    artistName: "Owner",
    url: "https://open.spotify.com/playlist/x",
    commaNames: [],
  });
  expect(playlist.querySelectorAll("a")).toHaveLength(1);
});

it("names the record label of a played release", async () => {
  expect(await renderRow({ label: "Western Vinyl" })).toContain(">Western Vinyl</span>");
  expect(await renderRow({})).not.toContain("log-label");
});
