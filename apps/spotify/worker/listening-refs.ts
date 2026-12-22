import { Effect, Option, Schema } from "effect";
import { LikedSnapshot } from "../../../packages/spotify-api/liked-metadata";
import { hiddenListeningTrack, listeningLink } from "../../../packages/spotify-api/listening";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import { LibraryAlbumRef } from "../../../packages/spotify-api/saved-library";
import type { LibraryArtistRef } from "../../../packages/spotify-api/saved-library";
import { artistRefsFor, optionalArtistCredits } from "./library-artists";
import type { Store } from "./poll";

type Hidden = typeof ListeningVisibility.Type;
type AlbumRef = typeof LibraryAlbumRef.Type;
type ArtistRef = typeof LibraryArtistRef.Type;
type Index = Parameters<typeof artistRefsFor>[1];
type Like = { readonly album: string; readonly albumId: string | null };

export type PlayRefs = {
  readonly albumRef?: AlbumRef;
  readonly artistRefs?: ReadonlyArray<ArtistRef>;
};

export type LikeAssociations = {
  readonly likes: ReadonlyMap<string, Like>;
  readonly index: NonNullable<Index>;
  readonly hidden: Hidden;
};

const parseSnapshot = Schema.decodeUnknownEffect(Schema.fromJsonString(LikedSnapshot));
const spotifyTrack = /^spotify:track:([a-zA-Z0-9]{22})$/;

export function loadLikeAssociations(current: Store, hidden: Hidden) {
  return Effect.gen(function* () {
    const raw = yield* Effect.tryPromise(() => current.get("spotify:likes:v1"));
    if (raw === null) {
      return null;
    }
    const snapshot = yield* parseSnapshot(raw);
    if (snapshot.completed <= 0) {
      return null;
    }
    const index = yield* optionalArtistCredits(current);
    if (!index) {
      return null;
    }
    const likes = new Map<string, Like>();
    for (const track of snapshot.tracks) {
      const url = listeningLink(`spotify:track:${track.trackId}`);
      if (!hiddenListeningTrack({ ...track, url }, hidden)) {
        likes.set(track.trackId, { album: track.album, albumId: track.albumId ?? null });
      }
    }
    return { likes, index, hidden } satisfies LikeAssociations;
  }).pipe(Effect.option, Effect.map(Option.getOrNull));
}

export function playRefs(
  play: { readonly uri: string; readonly artist: string; readonly album: string },
  associations: LikeAssociations | null,
): PlayRefs {
  const trackId = spotifyTrack.exec(play.uri)?.[1];
  const like = trackId === undefined ? undefined : associations?.likes.get(trackId);
  if (!associations || trackId === undefined || !like) {
    return {};
  }
  const artistRefs = artistRefsFor(
    { trackId, artist: play.artist },
    associations.index,
    associations.hidden,
  );
  const album = Schema.decodeUnknownOption(LibraryAlbumRef)({
    service: "spotify",
    id: like.albumId,
  });
  const albumRef =
    Option.isSome(album) && like.album === play.album && play.album !== "" ? album.value : null;
  if (artistRefs.length > 0) {
    return albumRef ? { artistRefs, albumRef } : { artistRefs };
  }
  return albumRef ? { albumRef } : {};
}

export function withPlayRefs<
  T extends { readonly uri: string; readonly artist: string; readonly album: string },
>(plays: ReadonlyArray<T>, associations: LikeAssociations | null): ReadonlyArray<T & PlayRefs> {
  if (!associations) {
    return plays;
  }
  return plays.map((play) => ({ ...play, ...playRefs(play, associations) }));
}
