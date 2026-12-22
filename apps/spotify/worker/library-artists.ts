import { Effect, Option, Schema } from "effect";
import { ArtistCreditIndex, artistCreditsKey } from "../../../packages/spotify-api/artist-credits";
import { LibraryArtistRef, savedTrackUri } from "../../../packages/spotify-api/saved-library";
import type { LibraryItem } from "../../../packages/spotify-api/saved-library";
import { ListeningUnavailable } from "../../../packages/spotify-api/listening-d1";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import { splitSpotifyCredit } from "../shared/credit-split";
import { memoizeByRaw } from "./hot-cache";
import type { Store } from "./poll";

type Index = typeof ArtistCreditIndex.Type;
type Ref = typeof LibraryArtistRef.Type;
const parseIndexSync = memoizeByRaw(
  Schema.decodeUnknownSync(Schema.fromJsonString(ArtistCreditIndex)),
);
const parseIndex = (raw: string) =>
  Effect.try({
    try: () => parseIndexSync(raw),
    catch: () => new ListeningUnavailable(),
  });

export const readArtistCredits = Effect.fn("Listening.artistCredits")(function* (current: Store) {
  const raw = yield* Effect.tryPromise({
    try: () => current.get(artistCreditsKey),
    catch: () => new ListeningUnavailable(),
  });
  if (raw === null) {
    return yield* Effect.fail(new ListeningUnavailable());
  }
  return yield* parseIndex(raw);
});

export function optionalArtistCredits(current: Store) {
  return readArtistCredits(current).pipe(Effect.option, Effect.map(Option.getOrNull));
}

type Hidden = typeof ListeningVisibility.Type;

export function commaNamesIn(index: Index | null, excluded: (trackId: string) => boolean) {
  const names = new Set<string>();
  for (const [trackId, credits] of Object.entries(index?.tracks ?? {})) {
    if (!excluded(trackId)) {
      for (const credit of credits) {
        if (credit.name.includes(", ")) {
          names.add(credit.name);
        }
      }
    }
  }
  return [...names].sort();
}

export function creditSplitter(index: Index | null, commaNames: ReadonlyArray<string>) {
  return (uri: string, artist: string): ReadonlyArray<string> => {
    if (!uri.startsWith("spotify:")) {
      return [artist];
    }
    const credits = index?.tracks[uri.slice(14)];
    if (credits && credits.map((credit) => credit.name).join(", ") === artist) {
      return credits.map((credit) => credit.name);
    }
    return splitSpotifyCredit(artist, commaNames);
  };
}

export function artistRefsFor(
  track: { readonly trackId: string; readonly artist: string },
  index: Index | null,
  hidden: Hidden,
): ReadonlyArray<Ref> {
  const credits = index?.tracks[track.trackId];
  if (
    !credits ||
    credits.map((credit) => credit.name).join(", ") !== track.artist ||
    credits.some((credit) => hidden.artists.includes(credit.name))
  ) {
    return [];
  }
  return credits.map(({ id, name }) => LibraryArtistRef.make({ service: "spotify", id, name }));
}

export function withArtistRefs<T extends { readonly trackId: string; readonly artist: string }>(
  track: T,
  index: Index | null,
  hidden: Hidden,
): T & { readonly artistRefs?: ReadonlyArray<Ref> } {
  const artistRefs = artistRefsFor(track, index, hidden);
  if (artistRefs.length === 0) {
    return track;
  }
  return { ...track, artistRefs };
}

export function artistLibraryItems<T extends typeof LibraryItem.Type>(
  items: ReadonlyArray<T>,
  index: Index,
  hidden: Hidden,
): ReadonlyArray<T & { readonly artistRefs?: ReadonlyArray<Ref> }> {
  return items.map((item) => {
    const uri = savedTrackUri(item.url);
    if (!uri) {
      return item;
    }
    const artistRefs = artistRefsFor(
      { trackId: uri.slice(14), artist: item.artist },
      index,
      hidden,
    );
    if (artistRefs.length === 0) {
      return item;
    }
    return { ...item, artistRefs };
  });
}

export function distinctArtistRefs(refs: ReadonlyArray<Ref>) {
  const distinct = new Map<string, Ref>();
  for (const ref of refs) {
    if (!distinct.has(ref.id)) {
      distinct.set(ref.id, ref);
    }
  }
  return [...distinct.values()];
}
