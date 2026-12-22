import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { NowView } from "./NowView";
import { OwnerNotice, OwnerTransport } from "./OwnerTransport";
import { Room } from "./room";
import { AlbumView } from "./AlbumView";

afterEach(() => vi.unstubAllGlobals());

it("hides owner playback controls from public visitors and shows them when enabled and ready", async () => {
  vi.stubGlobal("location", new URL("https://example.org/#/now"));
  const { model } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!model) {
    throw Error("Missing initial model");
  }

  const PublicNow = Room.make({
    init: () => ({ ...model, ownerMode: false, ownerPlayer: null }),
    update: ($) => $.model,
    view: (h, m) => NowView(h, m),
  });
  const publicHtml = (await Effect.runPromise(HtmlServer.renderToHtml(PublicNow, {}))).html;
  expect(publicHtml).not.toContain("now-transport");
  expect(publicHtml).not.toContain("Previous");

  const OwnerNow = Room.make({
    init: () => ({
      ...model,
      ownerMode: true,
      ownerPlayerStatus: "ready",
      ownerPlayer: {
        controlReady: true,
        isPlaying: true,
        deviceId: "dev-1",
        devices: [
          {
            id: "dev-1",
            name: "MacBook Pro",
            type: "Computer",
            isActive: true,
            volumePercent: 60,
          },
        ],
      },
    }),
    update: ($) => $.model,
    view: (h, m) => NowView(h, m),
  });
  const ownerHtml = (await Effect.runPromise(HtmlServer.renderToHtml(OwnerNow, {}))).html;
  expect(ownerHtml).toContain("Previous");
  expect(ownerHtml).toContain("Pause");
  expect(ownerHtml).toContain("Next");
  expect(ownerHtml).toContain("MacBook Pro (Computer)");

  const albumId = "1".repeat(22);
  const OwnerAlbum = Room.make({
    init: () => ({
      ...model,
      ownerMode: true,
      ownerPlayerStatus: "ready",
      ownerPlayer: { controlReady: true, isPlaying: false, deviceId: "dev-1", devices: [] },
      albumTarget: { service: "spotify", id: albumId },
      albumStatus: "ready",
      album: {
        service: "spotify",
        id: albumId,
        title: "Test LP",
        credits: ["Artist"],
        url: `https://open.spotify.com/album/${albumId}`,
        image: null,
        revision: "a".repeat(64),
        total: 1,
        offset: 0,
        items: [],
        nextOffset: null,
      },
    }),
    update: ($) => $.model,
    view: (h, m) => AlbumView(h, m),
  });
  const albumHtml = (await Effect.runPromise(HtmlServer.renderToHtml(OwnerAlbum, {}))).html;
  expect(albumHtml).toContain("Play album");
});

it("draws header playback only for the owner and never trusts another service's play state", async () => {
  vi.stubGlobal("location", new URL("https://example.org/#/recent"));
  const { model } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!model) {
    throw Error("Missing initial model");
  }
  const render = async (state: Partial<typeof model>) => {
    const fixture = Room.make({
      init: () => ({ ...model, ...state }),
      update: ($) => $.model,
      view: (h, m) => h.div.children(OwnerTransport(h, m), OwnerNotice(h, m)),
    });
    return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
  };
  const player = { controlReady: true, isPlaying: false, deviceId: null, devices: [] };
  const track = { title: "Song", artist: "Singer", album: "", url: null, artwork: null };

  expect(await render({ ownerMode: false })).not.toMatch(/nav-transport|nav-notice/);
  expect(await render({ ownerMode: true, ownerPlayerStatus: "loading" })).toContain(
    'aria-disabled="true"',
  );
  const bandcamp = await render({
    ownerMode: true,
    ownerPlayer: player,
    now: { service: "Bandcamp", state: "playing", track },
  });
  expect(bandcamp).toContain('aria-label="Play"');
  expect(bandcamp).not.toContain("aria-disabled");
  expect(await render({ ownerMode: true, ownerPlayerStatus: "denied" })).toContain(
    'href="/api/owner/player"',
  );
  expect(
    await render({ ownerMode: true, ownerPlayer: player, ownerPlayerError: "restricted" }),
  ).toContain("Spotify restricted playback");
});
