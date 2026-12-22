import { expect, it } from "vitest";
import { albumCover, albumRefOf, coverSet, coverUrl, pickArt, trackCover } from "./cover-url";

const id = "0123456789ABCDEFGHIJKL";
const hash = "a".repeat(40);
const spotify = `https://i.scdn.co/image/${hash}`;
const apple = "https://is1-ssl.mzstatic.com/image/thumb/a/b.jpg/300x300bb.jpg";
const sizedSource = (size: string) =>
  `https://i.scdn.co/image/ab67616d0000${size}${"b".repeat(24)}`;
const proxied = (source: string, size: number) =>
  `/api/covers/image?src=${encodeURIComponent(source)}&size=${size}`;

it("serves allowed remote images from our copy", () => {
  expect(coverUrl(spotify)).toBe(proxied(spotify, 300));
  expect(coverUrl(apple, 640)).toBe(proxied(apple, 640));
  expect(coverUrl(proxied(spotify, 300), 640)).toBe(proxied(spotify, 640));
});

it("asks for the Spotify source that matches the size", () => {
  expect(coverUrl(sizedSource("1e02"), 640)).toBe(proxied(sizedSource("b273"), 640));
  expect(coverUrl(sizedSource("4851"), 300)).toBe(proxied(sizedSource("1e02"), 300));
});

it("leaves same-origin, data and owner CDN images alone", () => {
  for (const source of [
    "/icon-512.png",
    "data:image/png;base64,AA==",
    "https://cdn.goosebumps.fm/user-content/music/a.jpg",
  ]) {
    expect(coverUrl(source)).toBe(source);
  }
});

it("never hotlinks anything else", () => {
  for (const source of [
    null,
    undefined,
    "",
    "https://f4.bcbits.com/img/a123_10.jpg",
    "https://tracker.example/a.jpg",
    "//i.scdn.co/image/x",
    String.raw`/\tracker.example/a.jpg`,
    "https://cdn.goosebumps.fm.evil.org/a.jpg",
    `http://i.scdn.co/image/${hash}`,
  ]) {
    expect(coverUrl(source)).toBeNull();
  }
});

it("builds covers only from exact Spotify ids", () => {
  expect(albumCover({ service: "spotify", id })).toBe(`/api/covers/spotify/album/${id}?size=300`);
  expect(albumCover({ service: "tidal", id })).toBeNull();
  expect(albumCover({ service: "spotify", id: `${id}/..` })).toBeNull();
  expect(trackCover(`spotify:track:${id}`, 640)).toBe(`/api/covers/spotify/track/${id}?size=640`);
  expect(trackCover(`https://open.spotify.com/track/${id}`)).toBe(
    `/api/covers/spotify/track/${id}?size=300`,
  );
  for (const other of [
    null,
    "lastfm:abc",
    "https://music.apple.com/za/song/1",
    `https://open.spotify.com/album/${id}`,
    `spotify:track:${id}x`,
  ]) {
    expect(trackCover(other)).toBeNull();
  }
  expect(albumRefOf(`https://open.spotify.com/album/${id}`)).toEqual({ service: "spotify", id });
  expect(albumRefOf(`https://open.spotify.com/track/${id}`)).toBeNull();
});

it("prefers known artwork, then the album, then the track", () => {
  const ref = { service: "spotify", id };
  const track = `spotify:track:${id}`;
  expect(pickArt(spotify, ref, track)).toBe(spotify);
  expect(pickArt("https://tracker.example/a.jpg", ref, track)).toBe(albumCover(ref));
  expect(pickArt(null, null, track)).toBe(trackCover(track));
  expect(pickArt(null, null, "lastfm:abc")).toBeNull();
});

it("offers small WebP copies of our own covers only", () => {
  const album = `/api/covers/spotify/album/${id}`;
  expect(coverSet(`${album}?size=300`)).toBe(
    ["120", "240", "360", "640"]
      .map((width) => `${album}?size=${width}&format=webp ${width}w`)
      .join(", "),
  );
  expect(coverSet(proxied(sizedSource("1e02"), 300))).toContain(
    `?src=${encodeURIComponent(sizedSource("b273"))}&size=120&format=webp 120w`,
  );
  expect(coverSet("/icon-512.png")).toBeUndefined();
});
