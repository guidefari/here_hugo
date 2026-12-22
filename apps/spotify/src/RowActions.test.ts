import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import type { LogRowInput } from "./LogRow";
import type { OwnerPlayback } from "./OwnerPlayerControls";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

const id = "0123456789ABCDEFGHIJKL";
const row: LogRowInput = {
  id: "recent-0",
  key: "k",
  kind: "track",
  title: "Repeat",
  href: `https://open.spotify.com/track/${id}`,
  art: null,
  credit: "Singer",
  release: "Album",
  commaNames: [],
  source: "spotify",
  time: null,
  lead: null,
  plays: null,
};

async function render(
  reminders: boolean,
  input: Partial<LogRowInput> = {},
  playback: OwnerPlayback = null,
) {
  vi.resetModules();
  vi.stubEnv("VITE_LISTENING_REMINDERS", String(reminders));
  vi.stubGlobal("window", {});
  vi.stubGlobal("location", new URL("https://example.org/#/recent"));
  const { App } = await import("./App");
  const { LogRow } = await import("./LogRow");
  const { Room } = await import("./room");
  const { model } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!model) {
    throw Error("Missing initial model");
  }
  const fixture = Room.make({
    init: () => model,
    update: ($) => $.model,
    view: (h) => h.ol.children(LogRow(h, { ...row, ...input }, playback)),
  });
  return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
}

it("collects the provider link and Remind into one named overflow menu", async () => {
  const html = await render(true);
  expect(html).toContain('aria-label="More actions for Repeat"');
  expect(html).toContain('popovertarget="recent-0"');
  expect(html).toContain('id="recent-0"');
  expect(html).toContain(`href="#/recording?id=${id}"`);
  expect(html).toContain(`data-remind="https://open.spotify.com/track/${id}"`);
  expect(html).toContain('data-kind="track"');
  expect(html).toContain('data-title="Repeat"');
  expect(html).toContain('aria-label="Remind me to listen to Repeat"');
  expect(html).toContain('aria-haspopup="dialog"');
  expect(html).not.toContain("Recording details");
});

it("shows a lone Remind as an icon button with its full accessible name", async () => {
  const html = await render(true, { href: null });
  expect(html).not.toContain("More actions for");
  expect(html).toContain('class="remind-action remind-icon"');
  expect(html).toContain('aria-label="Remind me to listen to Repeat"');
  expect(html).not.toContain(">Remind me<");
});

it("marks an external title and offers only the provider link when reminders are off", async () => {
  const html = await render(false, { href: "https://tidal.com/track/1" });
  expect(html).toContain('href="https://tidal.com/track/1"');
  expect(html).toContain("Opens TIDAL in a new tab");
  expect(html).not.toContain("data-remind");
  expect(html).not.toContain("More actions for");
});

it("says plainly when a time is unknown and why", async () => {
  const html = await render(false, { time: { kind: "unknown", reason: "Save date not provided" } });
  expect(html).toContain('class="no-time"');
  expect(html).toContain(">No time<");
  expect(html).toContain("Save date not provided");
  expect(html).not.toContain("<time");
});

it("writes known play counts as numbers with an accessible label", async () => {
  const html = await render(false, { plays: { count: 0, share: 0 } });
  expect(html).toContain('aria-label="0 plays"');
  expect(html).toContain(">0<");
});

it("offers Play only to the owner and only on Spotify songs", async () => {
  expect(await render(false)).not.toContain("log-play");
  const ready = await render(false, {}, { ready: true });
  expect(ready).toContain('aria-label="Play Repeat"');
  expect(ready).not.toContain("aria-disabled");
  expect(await render(false, {}, { ready: false })).toContain('aria-disabled="true"');
  for (const href of [
    null,
    "https://tidal.com/track/1",
    "https://music.apple.com/za/song/1",
    "https://artist.bandcamp.com/track/repeat",
    `https://open.spotify.com/album/${id}`,
  ]) {
    expect(await render(false, { href }, { ready: true })).not.toContain("log-play");
  }
});
