import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { ForgottenView } from "./ForgottenView";
import { Room } from "./room";
import type { Model } from "./room";
import { forgottenHref, forgottenYear } from "./route";

afterEach(() => vi.unstubAllGlobals());

const albums = Array.from({ length: 30 }, (_, index) => ({
  title: `Old album ${index}`,
  detail: "Singer",
  uri: null,
  sample: `spotify:track:${String(index).padStart(22, "0")}`,
  plays: 40 + index,
  last: Date.UTC(index < 3 ? 2019 : 2022, 4, 15),
}));

async function render(hash: string, extra: Partial<typeof Model.Type> = {}) {
  vi.stubGlobal("location", new URL(`https://example.org/${hash}`));
  const { model } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!model) {
    throw Error("Missing initial model");
  }
  const fixture = Room.make({
    init: () => ({ ...model, everyForgotten: { albums }, ...extra }),
    update: ($) => $.model,
    view: (h, m) => ForgottenView(h, m),
  });
  return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
}
const titles = (html: string) => html.match(/>Old album \d+<\/a>/g);

it("opens on today's picks with a link for every year", async () => {
  const html = await render(forgottenHref());
  expect(titles(html)).toHaveLength(24);
  expect(html.indexOf(forgottenHref("2022"))).toBeLessThan(html.indexOf(forgottenHref("2019")));
  expect(html.match(/aria-current="page"/g)).toHaveLength(1);
});

it("shows one year, most played first", async () => {
  const html = await render(forgottenHref("2019"));
  expect(titles(html)).toEqual([">Old album 2</a>", ">Old album 1</a>", ">Old album 0</a>"]);
  expect(html).toContain("Last played in 2019");
  expect(await render(forgottenHref("2015"))).toContain("Nothing you left behind in 2015.");
});

it("says when the list is loading or failed", async () => {
  expect(await render(forgottenHref(), { everyForgotten: null })).toContain("Loading…");
  const picks = { everyForgotten: null, forgotten: { albums: albums.slice(0, 24) } };
  expect(titles(await render(forgottenHref(), picks))).toHaveLength(24);
  expect(await render(forgottenHref("2022"), picks)).toContain("Loading…");
  const failed = { everyForgotten: null, everyForgottenFailed: true };
  expect(await render(forgottenHref(), failed)).toContain("Retry");
});

it("renders On this day sections with timeline links when available", async () => {
  const loaded = {
    onThisDay: {
      monthDay: "12-22",
      zone: "UTC",
      years: [
        {
          year: 2024,
          day: "2024-12-22",
          plays: 14,
          albums: [
            {
              title: "Winter Record",
              detail: "Season Artist",
              sample: "spotify:track:1111111111111111111111",
              plays: 6,
            },
          ],
        },
      ],
    },
  };
  const html = await render(forgottenHref(), loaded);
  expect(html).toContain("On 22 December, 2024");
  expect(html).toContain("14 plays");
  expect(html).toContain("#/timeline?day=2024-12-22");
  expect(html).toContain("Winter Record");
  expect(html).toContain("Season Artist");
  const waiting = await render(forgottenHref(), { ...loaded, everyForgotten: null });
  expect(waiting).not.toContain("Winter Record");
});

it("renders forgotten songs, repeat binges and listening eras on Remember", async () => {
  const html = await render(forgottenHref(), {
    rediscovery: {
      tracks: [
        {
          uri: "spotify:track:1111111111111111111111",
          title: "Dormant Gem",
          artist: "Old Favorite",
          album: "Classic LP",
          plays: 22,
          last: Date.UTC(2024, 5, 1),
        },
      ],
      streaks: [
        {
          uri: "spotify:track:2222222222222222222222",
          title: "Obsession Track",
          artist: "Loop Artist",
          album: "Loop LP",
          plays: 19,
          day: "2023-08-14",
        },
      ],
      eras: [
        {
          year: 2023,
          plays: 14_200,
          hours: 820.5,
          topArtist: "Era Artist",
          topAlbum: "Era Record",
          topAlbumArtist: "Era Artist",
          sample: "spotify:track:3333333333333333333333",
        },
      ],
    },
  });
  expect(html).toContain("Forgotten songs");
  expect(html).toContain("Dormant Gem");
  expect(html).toContain("Repeat binges");
  expect(html).toContain("Obsession Track");
  expect(html).toContain("Listening eras");
  expect(html).toContain("2023 · Era Record");
});

it("reads only a real year from the address", () => {
  expect(forgottenYear("#/forgotten?year=2022")).toBe("2022");
  for (const hash of ["#/forgotten", "#/forgotten?year=22", "#/albums?year=2022"]) {
    expect(forgottenYear(hash)).toBeNull();
  }
});
