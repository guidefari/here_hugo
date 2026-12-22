import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";

afterEach(() => vi.unstubAllGlobals());

async function render(hash: string) {
  vi.stubGlobal("location", new URL(`https://example.org/${hash}`));
  return (await Effect.runPromise(HtmlServer.renderToHtml(App, {}))).html;
}

const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;

it("renders one main and one h1 on every content route, Playlists included", async () => {
  for (const hash of [
    "#/recent",
    "#/timeline",
    "#/artists?month=2026-11",
    "#/albums",
    "#/tracks",
    "#/labels",
    "#/saved",
    "#/playlists",
    "#/now",
  ]) {
    const html = await render(hash);
    expect(count(html, /<main[ >]/g), hash).toBe(1);
    expect(count(html, /<h1[ >]/g), hash).toBe(1);
  }
  expect(await render("#/playlists")).toContain(">Playlists</h1>");
});

it("marks the current section and view at both levels", async () => {
  const html = await render("#/tracks?month=2026-11");
  expect(count(html, /aria-current="page"/g)).toBe(4);
  expect(html).toContain('href="#/artists?month=2026-11"');
  expect(html).toContain('href="#/recent"');
  expect(html).toContain('href="#/history"');
  expect(html).toContain('href="#/saved"');
  expect(html).toContain("Skip to content");
});

it("shows a single note for unknown routes and none for known ones", async () => {
  expect(await render("#/nonsense")).toContain("That page doesn’t exist. Showing Listening.");
  expect(await render("#/recent")).not.toContain("That page doesn’t exist");
  expect(await render("")).not.toContain("That page doesn’t exist");
});

it("keeps the header collection status out of the views", async () => {
  const html = await render("#/recent");
  expect(count(html, /Collection delayed/g)).toBeLessThanOrEqual(1);
  expect(count(html, /class="listening-status"/g)).toBe(1);
});

it("names the four sections Listening, Charts, History and Library", async () => {
  const html = await render("#/recent");
  for (const label of ["Listening", "Charts", "History", "Library"]) {
    expect(html).toContain(`>${label}</span>`);
  }
  expect(html).not.toContain(">Archive</span>");
  expect(html).not.toContain(">Collection</span>");
});

it("serves Latest and a chosen day with one heading and day stepping both ways", async () => {
  const latest = await render("#/recent");
  const dated = await render("#/timeline?day=2026-03-04");
  for (const html of [latest, dated]) {
    expect(count(html, /<h1[ >]/g)).toBe(1);
    expect(html).toContain('href="#/recent"');
  }
  expect(latest).not.toContain('aria-label="Pick a day"');
  expect(dated).toContain('aria-label="Pick a day"');
  expect(latest).toContain('aria-current="page">Latest<');
  expect(dated).not.toContain('aria-current="page">Latest<');
  expect(dated).toContain(">Wednesday, 4 March 2026</h1>");
  expect(dated).toContain('value="2026-03-04"');
  expect(dated).toMatch(/href="#\/timeline\?day=2026-03-03"[^>]*aria-keyshortcuts="\["/);
  expect(dated).toMatch(/href="#\/timeline\?day=2026-03-05"[^>]*aria-keyshortcuts="\]"/);
});

it("keeps Latest free of a date field and offers Yesterday as the previous step", async () => {
  const html = await render("#/recent");
  expect(html).not.toContain('type="date"');
  expect(html).toMatch(/aria-keyshortcuts="\["[^>]*>← Yesterday</);
});

it("moves focus to Close when About opens", async () => {
  const html = await render("#/recent");
  expect(html).toMatch(/autofocus[^>]*>Close</);
});
