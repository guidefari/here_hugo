import type { LibraryCreditPage } from "../shared/library-credit";

type Page = typeof LibraryCreditPage.Type;
type Saved = Page["items"][number];
type Played = Page["history"]["tracks"][number];

export type AlbumSong = {
  readonly key: string;
  readonly title: string;
  readonly artist: string;
  readonly url: string | null;
  readonly artistRefs?: Saved["artistRefs"];
  readonly plays: number | null;
  readonly saved: { readonly at: number | null } | null;
};

const keyOf = ({ url, title, artist }: Saved | Played) =>
  url ?? `${title}\u0000${artist}`.toLowerCase();

export function albumSongs(items: Page["items"], tracks: Page["history"]["tracks"]) {
  const songs = new Map<string, AlbumSong>();
  for (const track of tracks) {
    const key = keyOf(track);
    songs.set(key, {
      key,
      title: track.title,
      artist: track.artist,
      url: track.url,
      plays: track.plays + (songs.get(key)?.plays ?? 0),
      saved: null,
    });
  }
  for (const item of items) {
    const key = keyOf(item);
    const known = songs.get(key);
    if (known?.saved) {
      continue;
    }
    songs.set(key, {
      key,
      title: item.title,
      artist: item.artist,
      url: item.url,
      artistRefs: item.artistRefs,
      plays: known?.plays ?? null,
      saved: { at: item.savedAt },
    });
  }
  return [...songs.values()];
}
