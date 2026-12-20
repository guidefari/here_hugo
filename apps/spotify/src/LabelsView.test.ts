import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { LabelsView } from "./LabelsView";
import { readLabels } from "./labels-client";
import { Room } from "./room";
import { labelHref } from "./route";

const id = "0123456789ABCDEFGHIJKL";
const track = {
  label: "Z & Q + #1",
  release: `https://open.spotify.com/album/${id}`,
  artist: "Artist One",
  album: "The Album",
  title: "First Song",
  url: `https://open.spotify.com/track/${id}`,
  image: `https://i.scdn.co/image/${"a".repeat(40)}`,
};
const second = "https://music.apple.com/za/album/123";
const items = [
  track,
  {
    ...track,
    label: track.label.toLowerCase(),
    title: "Next Song",
    artist: "Guest",
    url: "https://music.apple.com/za/song/456",
  },
  { ...track, album: "Saved Album", title: "Saved Album", url: second, release: second },
  { ...track, label: "Alpha", album: "Other" },
];

afterEach(() => vi.unstubAllGlobals());

async function render(
  hash: string,
  query = "",
  sort: "count" | "name" = "count",
  indexing = false,
) {
  vi.stubGlobal("location", new URL(`https://example.org/${hash}`));
  const { model, html } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!model) {
    throw Error("Missing initial model");
  }
  expect(html).toContain('href="#/labels"');
  expect(html).toContain("Loading labels");
  const labels = await Effect.runPromise(
    readLabels(async (input) => {
      expect(String(input)).toBe("/api/listening/labels");
      return Response.json({ indexing, items });
    }),
  );
  const fixture = Room.make({
    init: () => ({ ...model, labels, labelsStatus: "ready", labelQuery: query, labelSort: sort }),
    update: ($) => $.model,
    view: (h, m) => LabelsView(h, m),
  });
  return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
}

it("ranks distinct releases, sorts by name and filters normalized labels", async () => {
  const href = labelHref(track.label);
  const ranked = await render("#/labels");
  expect(ranked).toContain(href);
  expect(ranked).toContain("2 releases");
  const alpha = labelHref("Alpha");
  expect(ranked.indexOf(href)).toBeLessThan(ranked.indexOf(alpha));
  const alphabetical = await render("#/labels", "", "name");
  expect(alphabetical).toContain(alpha);
  expect(alphabetical.indexOf(href)).toBeGreaterThan(alphabetical.indexOf(alpha));
  const filtered = await render("#/labels", "  aLP ");
  expect(filtered).toContain(alpha);
  expect(filtered).not.toContain(href);
  expect(await render("#/labels", "missing")).toContain("No labels match");
});

it("deep links to complete release groups with artwork, credits and recording links", async () => {
  const html = await render(labelHref(track.label.toLowerCase()));
  expect(html.match(/<section/g)).toHaveLength(2);
  for (const value of [
    track.image,
    track.release,
    track.url,
    track.artist,
    "Guest",
    "Next Song",
    second,
    `#/recording?id=${id}`,
    "#/recording?id=apple:456",
  ]) {
    expect(html).toContain(value);
  }
  expect(html.match(/Saved Album/g)).toHaveLength(1);
  expect(html).not.toContain("Other");
  expect(html).toContain("All labels");
});

it("distinguishes an incomplete index from missing credits and rejects malformed data", async () => {
  const href = labelHref("Missing");
  expect(await render(href)).toContain("No releases found");
  const indexing = await render(href, "", "count", true);
  expect(indexing).toContain("Still indexing");
  expect(indexing).not.toContain("No releases found");
  const invalid = await Effect.runPromise(
    Effect.result(readLabels(async () => Response.json({ items: [{}] }))),
  );
  expect(invalid._tag).toBe("Failure");
});
