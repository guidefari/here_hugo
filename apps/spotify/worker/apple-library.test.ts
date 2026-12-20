import { expect, it } from "vitest";
import { Schema } from "effect";
import { MusicTarget } from "../shared/reminders";
import { visibleListening } from "../../../packages/spotify-api/listening";
import { appleLibrary, appleTarget } from "./apple-library";

const cover = "https://is1-ssl.mzstatic.com/image/thumb/a/240x240bb.jpg";
const url = "https://music.apple.com/za/album/123";
const item = { artist: "Babyfather", title: "BBF", album: "BBF", url: null, savedAt: null };
const store = {
  get: async (key: string) =>
    key === "apple:grant"
      ? JSON.stringify({ developer: "developer", user: "private" })
      : JSON.stringify({
          '["bbf","babyfather",""]': [url, cover],
          '["untrusted","babyfather",""]': [url, "https://example.org/private"],
        }),
  put: async () => {},
};
it("enriches exact albums only and ignores unsafe images", async () => {
  const page = await appleLibrary(
    store,
    {
      items: [item, { ...item, title: "Untrusted" }, { ...item, artist: "Another" }],
      nextCursor: null,
      artwork: {},
    },
    "album",
  );
  expect(page.items.map((x) => x.url)).toEqual([url, null, null]);
  expect(page.artwork).toEqual({ [url]: cover });
});
it("validates Apple shares through the public catalog and respects visibility", async () => {
  const share = "https://music.apple.com/za/album/name/123?i=456";
  const signal = new AbortController().signal;
  const send = async (path: string, init: RequestInit) => {
    expect(init.signal?.aborted).toBe(signal.aborted);
    expect(path).toBe("https://api.music.apple.com/v1/catalog/za/songs/456");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer developer");
    expect(new Headers(init.headers).has("music-user-token")).toBe(false);
    expect(init.redirect).toBe("manual");
    return Response.json({
      data: [
        {
          id: "456",
          type: "songs",
          attributes: { name: "Song", artistName: "Artist", albumName: "Album" },
        },
      ],
    });
  };
  const target = await appleTarget(share, store, visibleListening, signal, send);
  expect(Schema.decodeUnknownSync(MusicTarget)(target)).toMatchObject({
    kind: "track",
    url: "https://music.apple.com/za/song/456",
  });
  expect(
    await appleTarget(share, store, { ...visibleListening, artists: ["Artist"] }, signal, send),
  ).toBeNull();
  expect(
    await appleTarget(
      "https://music.apple.com.evil.org/za/song/456",
      store,
      visibleListening,
      signal,
      send,
    ),
  ).toBeNull();
});
