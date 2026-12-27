import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { AlbumGrid } from "./ListeningParts";
import { Room } from "./room";

afterEach(() => vi.unstubAllGlobals());

async function render() {
  vi.stubGlobal("location", new URL("https://example.org/#/albums"));
  const { model } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!model) {
    throw Error("Missing initial model");
  }
  const fixture = Room.make({
    init: () => model,
    update: ($) => $.model,
    view: (h) =>
      AlbumGrid(h, {
        items: [
          { title: "Album One", detail: "Artist", uri: null, sample: null, plays: 24 },
          { title: "Album Two", detail: "Artist", uri: null, sample: null, plays: 1 },
        ],
        artwork: {},
        commaNames: [],
      }),
  });
  return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
}

it("states rank and plays separately so a count never reads as a decimal", async () => {
  const html = await render();
  expect(html).toContain(">No. 1<");
  expect(html).toContain(">24 song plays<");
  expect(html).toContain(">1 song play<");
  expect(html).not.toContain("1. 24");
  expect(html).toContain('href="#/credit?artist=Artist&amp;album=Album+One">Album One</a>');
  expect(html).toContain('href="#/credit?artist=Artist">Artist</a>');
});
