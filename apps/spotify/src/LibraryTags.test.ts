import { HtmlServer } from "@effect/ui/html";
import { Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { LibraryTags } from "./LibraryTags";
import { Room } from "./room";

afterEach(() => vi.unstubAllGlobals());
it("shows classifications publicly but gates all editing behind owner opt-in", async () => {
  vi.stubGlobal("location", new URL("https://example.org/#/saved"));
  const { model } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
  if (!model) {
    throw new Error("Initial model missing");
  }
  const state = {
    key: "https://example.org/album",
    revision: 0,
    overridden: false,
    assignment: {
      broad: ["Electronic"],
      sounds: ["Microfunk"],
      basis: "artist-declared" as const,
      sources: ["https://example.org/release"],
    },
  };
  const render = async (owner: boolean, editing: boolean) => {
    const fixture = Room.make({
      init: () => model,
      update: ($) => $.model,
      view: (h) =>
        LibraryTags(h, {
          state,
          owner,
          scope: "fixture",
          editor: editing
            ? {
                target: state,
                broad: "Electronic",
                sounds: "Microfunk",
                busy: false,
                error: "Example save error",
              }
            : null,
        }),
    });
    return (await Effect.runPromise(HtmlServer.renderToHtml(fixture, {}))).html;
  };
  const publicHtml = await render(false, false);
  expect(publicHtml).toContain("Microfunk");
  expect(publicHtml).not.toContain("Edit tags");
  expect(publicHtml).not.toContain("<form");
  expect(await render(false, true)).not.toContain("<form");
  expect(await render(true, false)).toContain("Edit tags");
  const editor = await render(true, true);
  expect(editor).toContain('for="fixture-broad-tags"');
  expect(editor).toContain("Save tags");
  expect(editor).toContain('role="alert"');
  expect(editor).toContain('type="submit"');
});
