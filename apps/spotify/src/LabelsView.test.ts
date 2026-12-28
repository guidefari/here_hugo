import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { LabelsView } from "./LabelsView";
import { readLabels } from "./labels-client";
import { Room } from "./room";
import type { Model } from "./room";
import { labelHref } from "./route";
import type { LabelLibrary } from "../shared/labels";
import { labelKey } from "../shared/labels";
import type { LabelEnrichment } from "../shared/label-enrichment";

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
  libraryItems: (typeof LabelLibrary.Type)["items"] = items,
  extra: Partial<typeof Model.Type> = {},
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
      return Response.json({ indexing, items: libraryItems });
    }),
  );
  const fixture = Room.make({
    init: () => ({
      ...model,
      labels,
      labelsStatus: "ready",
      labelQuery: query,
      labelSort: sort,
      ...extra,
    }),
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

it("shows sourced label images in crates and headers with covers underneath and a source link", async () => {
  const image = {
    url: "https://f4.bcbits.com/img/0022633971_10.jpg",
    source: "https://warprecords.bandcamp.com/",
  };
  const labels = { indexing: false, items, images: { [labelKey(track.label)]: image } };
  const directory = await render("#/labels", "", "count", false, items, { labels });
  expect(directory).toContain('class="label-logo"');
  expect(directory).toContain(encodeURIComponent(image.url));
  expect(directory).toContain(encodeURIComponent(track.image));
  expect(directory).toContain('loading="lazy"');
  const detail = await render(labelHref(track.label), "", "count", false, items, { labels });
  expect(detail).toContain('class="page-header has-art"');
  expect(detail).toContain('class="label-logo"');
  expect(detail).toContain('fetchpriority="high"');
  expect(detail).toContain(`href="${image.source}"`);
  expect(detail).toContain("Image from Bandcamp");
  const fallback = await render(labelHref("Alpha"), "", "count", false, items, { labels });
  expect(fallback).not.toContain('class="label-logo"');
  expect(fallback).toContain('class="cover-stack"');
});

it("keeps enrichment diagnostics collapsed and separates misses, retry backlogs and provider availability", async () => {
  const now = Date.UTC(2026, 11, 21, 12);
  const enrichment: LabelEnrichment = {
    observedAt: now,
    eligible: 1250,
    processed: 24,
    sourced: 4,
    noMatch: 12,
    retrying: 8,
    pending: 1226,
    nextRetryAt: now + 60_000,
    providers: {
      musicbrainz: { status: "cooldown", retryAt: now + 7_200_000, failures: 2 },
      wikidata: { status: "ready", failures: 0 },
    },
  };
  const labels = { indexing: false, items, enrichment };
  const html = await render("#/labels", "", "count", false, items, { labels });
  expect(html).toContain('<details class="label-enrichment">');
  expect(html).toContain("Enrichment status");
  expect(html).toContain("4 of 1,250 labels sourced");
  expect(html).toContain("No confident match");
  expect(html).toContain("Awaiting retry");
  expect(html).toContain("Paused until");
  expect(html).toContain("2 consecutive failures");
  expect(html).toContain("Ready for requests");
  expect(html).toContain("Next label retry:");
  expect(html).toContain("Processed includes deferred checks");
  expect(html.indexOf("Enrichment status")).toBeLessThan(
    html.indexOf('aria-label="Search labels"'),
  );
  expect(await render(labelHref(track.label), "", "count", false, items, { labels })).not.toContain(
    "Enrichment status",
  );
});

it("shows unknown diagnostics without implying healthy providers or a complete enrichment backlog", async () => {
  const now = Date.UTC(2026, 11, 21, 12);
  const enrichment: LabelEnrichment = {
    observedAt: now,
    eligible: 1,
    processed: 1,
    sourced: 0,
    noMatch: 0,
    retrying: 1,
    pending: 0,
    nextRetryAt: now - 1,
    providers: {
      musicbrainz: { status: "unknown" },
      wikidata: { status: "ready", failures: 3 },
    },
  };
  const html = await render("#/labels", "", "count", false, items, {
    labels: { indexing: false, items, enrichment },
  });
  expect(html).toContain("Status unavailable");
  expect(html).toContain("Ready to retry");
  expect(html).toContain("3 consecutive failures");
  expect(html).toContain("Retry due:");
  expect(
    await render("#/labels", "", "count", false, items, {
      labels: { indexing: false, items, enrichment: null },
    }),
  ).toContain("Enrichment status unavailable");
});

it("shows a label as covers only until one is opened", async () => {
  const label = track.label.toLowerCase();
  const wall = await render(labelHref(label));
  expect(wall.match(/class="tile"/g)).toHaveLength(2);
  expect(wall.match(/aria-expanded="false"/g)).toHaveLength(2);
  expect(wall).toContain(labelHref(track.label, track.release).replaceAll("&", "&amp;"));
  expect(wall).toContain(encodeURIComponent(track.image ?? ""));
  expect(wall).toContain("2 saved tracks");
  expect(wall).toContain("All labels");
  for (const value of ["Next Song", "open-release", "Other"]) {
    expect(wall).not.toContain(value);
  }
});

it("opens one release beside its cover with its songs, credits and links", async () => {
  const html = await render(labelHref(track.label, track.release));
  expect(html.match(/aria-expanded="true"/g)).toHaveLength(1);
  expect(html.match(/id="open-release"/g)).toHaveLength(1);
  const panel = html.slice(html.indexOf('id="open-release"'));
  for (const value of [
    `#/album?service=spotify&amp;id=${id}`,
    track.release,
    track.url,
    "Guest",
    "Next Song",
    `#/recording?id=${id}`,
    "#/recording?id=apple:456",
    'aria-label="Close The Album"',
  ]) {
    expect(panel).toContain(value);
  }
  expect(html.match(/view-transition-name:\s*release-0/g)).toHaveLength(1);
  expect(await render(labelHref(track.label, "https://example.org/nope"))).not.toContain(
    "open-release",
  );
});

it("joins an album saved on two services into one release", async () => {
  const apple = {
    ...track,
    release: second,
    album: "The Album - EP",
    artist: "Artist One & Guest",
    title: "First Song (feat. Guest)",
    url: "https://music.apple.com/za/song/1",
  };
  const extra = { ...apple, title: "Only On Apple", url: "https://music.apple.com/za/song/2" };
  const other = { ...apple, release: "https://music.apple.com/za/album/9", artist: "Nobody" };
  const saved = [apple, extra, other, track];
  const wall = await render(labelHref(track.label), "", "count", false, saved);
  expect(wall.match(/class="tile"/g)).toHaveLength(2);
  for (const link of [track.release, second]) {
    const html = await render(labelHref(track.label, link), "", "count", false, saved);
    const panel = html.slice(html.indexOf('id="open-release"'));
    expect(panel).toContain(`href="${track.release}"`);
    expect(panel).toContain(`href="${second}"`);
    expect(panel).toContain("Only On Apple");
    expect(panel).not.toContain("First Song (feat. Guest)");
  }
});

it("renders the actual label-facts provider and accepts both sourced formats", async () => {
  for (const [source, provider] of [
    ["https://www.wikidata.org/entity/Q123", "Wikidata"],
    ["https://musicbrainz.org/label/0a1b2c3d-1111-2222-3333-444455556666", "MusicBrainz"],
  ]) {
    const labels = await Effect.runPromise(
      readLabels(async () =>
        Response.json({
          indexing: false,
          items,
          facts: {
            [labelKey(track.label)]: {
              name: track.label,
              type: "Record label",
              area: "Germany",
              begin: "2007",
              end: null,
              links: [],
              source,
            },
          },
        }),
      ),
    );
    const html = await render(labelHref(track.label), "", "count", false, items, { labels });
    expect(html).toContain(`Facts from ${provider}`);
    expect(html).toContain(`href="${source}"`);
  }
  expect(await render(labelHref(track.label))).toContain("No sourced label facts yet.");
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

it("shows verified Bandcamp album and track releases in the label directory and detail view", async () => {
  const releases = [
    "https://imprint.bandcamp.com/album/record",
    "https://imprint.bandcamp.com/track/song",
  ].map((url) => ({
    ...track,
    label: "Bandcamp Imprint",
    title: url.endsWith("song") ? "Single" : "Record",
    album: "",
    url,
    release: url,
    image: null,
    source: "https://credits.example/release",
  }));
  const href = labelHref("Bandcamp Imprint");
  const directory = await render("#/labels", "", "count", false, releases);
  expect(directory).toContain(href);
  expect(directory).toContain("2 releases");
  for (const release of releases) {
    const detail = await render(
      labelHref("Bandcamp Imprint", release.release),
      "",
      "count",
      false,
      releases,
    );
    expect(detail).toContain(`href="${release.url}"`);
    expect(detail).toContain(release.title);
    expect(detail).toContain(release.artist);
    expect(detail).not.toContain("#/recording");
    expect(detail).toContain('href="https://credits.example/release"');
    expect(detail.match(/Label credit from Bandcamp/g)).toHaveLength(1);
  }
});

const many = Array.from({ length: 95 }, (_, index) => ({
  ...track,
  label: `${index < 50 ? "Alpha" : "Beta"} ${String(index).padStart(3, "0")}`,
  release: `https://open.spotify.com/album/${String(index).padStart(22, "A")}`,
  url: `https://open.spotify.com/track/${String(index).padStart(22, "B")}`,
}));

it("bounds the directory to a page and offers letter and page controls", async () => {
  const first = await render("#/labels", "", "name", true, many);
  expect(first.match(/class="tile"/g)).toHaveLength(40);
  expect(first).toContain('class="label-letter"');
  expect(first).toContain("95 labels · showing 1 to 40");
  expect(first).toContain("Page 1 of 3");
  expect(first).toContain('aria-label="Jump to labels starting with"');
  expect(first).toContain(">All letters<");
  expect(first).toContain("Still indexing labels. Results may be incomplete.");
  const last = await render("#/labels", "", "name", false, many, { labelPage: 2 });
  expect(last).toContain("showing 81 to 95");
  expect(last).toContain("Page 3 of 3");
  const beta = await render("#/labels", "", "name", false, many, { labelLetter: "B" });
  expect(beta).toContain("45 labels · showing 1 to 40");
  expect(beta).toContain('aria-pressed="true">B<');
  expect(beta).not.toContain("Alpha 001");
});
