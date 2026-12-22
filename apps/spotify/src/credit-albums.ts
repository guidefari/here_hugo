import type { LibraryArtistPage } from "../shared/library-artist";
import type { LibraryCreditPage } from "../shared/library-credit";
import { count } from "./counts";
import { albumCover, pickArt } from "./cover-url";
import { albumCreditHref } from "./credit-links";
import { albumHref } from "./route";

export type ArtistAlbum = {
  readonly key: string;
  readonly title: string;
  readonly href: string;
  readonly art: string | null;
  readonly meta: string | null;
};

const titleKey = (title: string) => title.trim().toLowerCase();

export function savedAlbums(page: typeof LibraryArtistPage.Type): ReadonlyArray<ArtistAlbum> {
  return page.albums.map(({ ref, title, savedSongs }) => ({
    key: ref.id,
    title,
    href: albumHref(ref) ?? "",
    art: albumCover(ref),
    meta: count(savedSongs, "saved song"),
  }));
}

export function creditedAlbums(
  page: typeof LibraryCreditPage.Type,
  known: ReadonlyArray<ArtistAlbum> = [],
): ReadonlyArray<ArtistAlbum> {
  const albums = new Map<string, ArtistAlbum>();
  const seen = new Set(known.map(({ title }) => titleKey(title)));
  const songs = [
    ...page.items.map((item) => ({ ...item, ref: item.albumRef })),
    ...page.history.tracks.map((track) => ({ ...track, ref: null })),
  ];
  for (const { title, artist, album, url, ref } of songs) {
    const key = titleKey(album);
    const href = albumHref(ref) ?? albumCreditHref(artist, album);
    if (href && !seen.has(key) && !albums.has(key) && key !== titleKey(title)) {
      albums.set(key, { key, title: album, href, art: pickArt(null, ref, url), meta: null });
    }
  }
  return [...known, ...albums.values()];
}
