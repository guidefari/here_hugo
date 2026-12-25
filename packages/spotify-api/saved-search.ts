import { LibraryAlbumRef, savedPageSize } from "./saved-library";
import type { LibraryItem, SavedCursor, SavedFilter } from "./saved-library";
import { hiddenListeningTrack, listeningLink } from "./listening";
import type { ListeningVisibility } from "./listening";
import type { LikedTrack } from "./liked-metadata";

type Searchable = {
  readonly title: string;
  readonly artist: string;
  readonly album: string;
};

function normalize(text: string) {
  return text
    .normalize("NFKD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

type NormalizedFields = readonly [string, string, string];
const fieldCache = new WeakMap<Searchable, NormalizedFields>();

function normalizedFields(item: Searchable): NormalizedFields {
  const cached = fieldCache.get(item);
  if (cached) {
    return cached;
  }
  const fields: NormalizedFields = [
    normalize(item.title),
    normalize(item.artist),
    normalize(item.album),
  ];
  fieldCache.set(item, fields);
  return fields;
}

export function savedSearch(query: string) {
  const phrase = normalize(query);
  const terms = [...new Set(phrase.split(" ").filter(Boolean))];
  return (item: Searchable): number | null => {
    if (!query.trim()) {
      return 0;
    }
    if (terms.length === 0) {
      return null;
    }
    const fields = normalizedFields(item);
    if (
      !terms.every(
        (term) => fields[0].includes(term) || fields[1].includes(term) || fields[2].includes(term),
      )
    ) {
      return null;
    }
    if (fields[0] === phrase || fields[1] === phrase || fields[2] === phrase) {
      return 0;
    }
    const words = new Set([
      ...fields[0].split(" "),
      ...fields[1].split(" "),
      ...fields[2].split(" "),
    ]);
    return terms.every((term) => words.has(term)) ? 1 : 2;
  };
}

export function searchSavedItems<T extends Searchable>(items: ReadonlyArray<T>, query: string) {
  const relevance = savedSearch(query);
  return items
    .flatMap((item) => {
      const rank = relevance(item);
      return rank === null ? [] : [{ item, rank }];
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item);
}

export function savedTrackPage(
  tracks: ReadonlyArray<LikedTrack>,
  filter: typeof SavedFilter.Type,
  cursor: typeof SavedCursor.Type | null,
  hidden: typeof ListeningVisibility.Type,
) {
  const relevance = savedSearch(filter.q);
  const after = cursor?.after;
  let total = 0;
  const matches: Array<{
    track: LikedTrack;
    rank: number;
    url: string | null;
  }> = [];
  for (const track of tracks) {
    const rank = relevance(track);
    const url = listeningLink(`spotify:track:${track.trackId}`);
    if (rank === null || hiddenListeningTrack({ ...track, url }, hidden)) {
      continue;
    }
    total += 1;
    if (after && "trackId" in after) {
      const alreadySaved =
        track.savedAt > after.savedAt ||
        (track.savedAt === after.savedAt && track.trackId >= after.trackId);
      if (after.rank === undefined && alreadySaved) {
        continue;
      }
      if (
        after.rank !== undefined &&
        (rank < after.rank || (rank === after.rank && alreadySaved))
      ) {
        continue;
      }
    }
    if (filter.q.trim() || matches.length <= savedPageSize) {
      matches.push({ track, rank, url });
    }
  }
  if (filter.q.trim()) {
    matches.sort((a, b) => {
      const order = a.rank - b.rank || b.track.savedAt - a.track.savedAt;
      if (order || a.track.trackId === b.track.trackId) {
        return order;
      }
      return a.track.trackId < b.track.trackId ? 1 : -1;
    });
  }
  const page = matches.slice(0, savedPageSize);
  const last = page.at(-1);
  return {
    items: page.map(({ track: { title, artist, album, savedAt, albumId }, url }) => {
      const item: typeof LibraryItem.Type & Pick<LikedTrack, "savedAt"> = {
        title,
        artist,
        album,
        savedAt,
        url,
      };
      if (albumId && /^[a-zA-Z0-9]{22}$/.test(albumId)) {
        return { ...item, albumRef: LibraryAlbumRef.make({ service: "spotify", id: albumId }) };
      }
      return item;
    }),
    nextCursor:
      matches.length > savedPageSize && last
        ? JSON.stringify({
            ...filter,
            after: { trackId: last.track.trackId, savedAt: last.track.savedAt, rank: last.rank },
          })
        : null,
    artwork: {},
    total,
  };
}
