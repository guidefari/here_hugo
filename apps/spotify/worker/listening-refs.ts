import { Effect, Option, Schema } from "effect";
import { LikedSnapshot } from "../../../packages/spotify-api/liked-metadata";
import { hiddenListeningTrack, listeningLink } from "../../../packages/spotify-api/listening";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import { LibraryAlbumRef } from "../../../packages/spotify-api/saved-library";
import type { LibraryArtistRef } from "../../../packages/spotify-api/saved-library";
import { artistCreditsKey, ArtistCreditIndex } from "../../../packages/spotify-api/artist-credits";
import { memoizeByRaw } from "./hot-cache";
import { artistRefsFor, commaNamesIn, creditSplitter } from "./library-artists";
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

type AlbumLike = { readonly albumId: string; readonly names: ReadonlyArray<string> };

export type LikeAssociations = {
  readonly likes: ReadonlyMap<string, Like>;
  readonly albums: ReadonlyMap<string, ReadonlyArray<AlbumLike>>;
  readonly split: ReturnType<typeof creditSplitter>;
  readonly index: NonNullable<Index>;
  readonly hidden: Hidden;
};

const decodeSnapshot = memoizeByRaw(Schema.decodeUnknownSync(Schema.fromJsonString(LikedSnapshot)));
const decodeCredits = memoizeByRaw(
  Schema.decodeUnknownSync(Schema.fromJsonString(ArtistCreditIndex)),
);
const spotifyTrack = /^spotify:track:([a-zA-Z0-9]{22})$/;

let cachedAssocKey: { likes: string; credits: string; hidden: string } | null = null;
let cachedAssocValue: LikeAssociations | null = null;

export function loadLikeAssociations(current: Store, hidden: Hidden) {
  return Effect.gen(function* () {
    const [rawLikes, rawCredits] = yield* Effect.all(
      [
        Effect.tryPromise(() => current.get("spotify:likes:v1")),
        Effect.tryPromise(() => current.get(artistCreditsKey)),
      ],
      { concurrency: "unbounded" },
    );
    if (rawLikes === null || rawCredits === null) {
      return null;
    }
    const hiddenKey = JSON.stringify(hidden);
    if (
      cachedAssocKey !== null &&
      cachedAssocKey.likes === rawLikes &&
      cachedAssocKey.credits === rawCredits &&
      cachedAssocKey.hidden === hiddenKey
    ) {
      return cachedAssocValue;
    }
    const snapshot = yield* Effect.try(() => decodeSnapshot(rawLikes));
    if (snapshot.completed <= 0) {
      return null;
    }
    const index = yield* Effect.try(() => decodeCredits(rawCredits));
    const likes = new Map<string, Like>();
    const albums = new Map<string, Array<AlbumLike>>();
    const split = creditSplitter(
      index,
      commaNamesIn(index, () => false),
    );
    for (const track of snapshot.tracks) {
      const uri = `spotify:track:${track.trackId}`;
      if (!hiddenListeningTrack({ ...track, url: listeningLink(uri) }, hidden)) {
        likes.set(track.trackId, { album: track.album, albumId: track.albumId ?? null });
        const names = split(uri, track.artist);
        if (track.albumId && !names.some((name) => hidden.artists.includes(name))) {
          const known = albums.get(track.album) ?? [];
          known.push({ albumId: track.albumId, names });
          albums.set(track.album, known);
        }
      }
    }
    const built = { likes, albums, split, index, hidden } satisfies LikeAssociations;
    cachedAssocKey = { likes: rawLikes, credits: rawCredits, hidden: hiddenKey };
    cachedAssocValue = built;
    return built;
  }).pipe(Effect.option, Effect.map(Option.getOrNull));
}

type Play = { readonly uri: string; readonly artist: string; readonly album: string };

const decodeAlbum = Schema.decodeUnknownOption(LibraryAlbumRef);

function soleAlbumId(play: Play, { albums, split, hidden }: LikeAssociations) {
  const names = split(play.uri, play.artist);
  if (
    names.some((name) => hidden.artists.includes(name)) ||
    hidden.albums.some((album) => album.album === play.album && names.includes(album.artist))
  ) {
    return null;
  }
  const ids = new Set(
    (albums.get(play.album) ?? [])
      .filter((like) => like.names.some((name) => names.includes(name)))
      .map((like) => like.albumId),
  );
  const [id, other] = ids;
  return other === undefined ? (id ?? null) : null;
}

function albumRefFor(play: Play, like: Like | undefined, associations: LikeAssociations) {
  if (play.album === "") {
    return null;
  }
  if (like?.albumId && like.album !== play.album) {
    return null;
  }
  const id = like?.albumId ?? soleAlbumId(play, associations);
  return Option.getOrNull(decodeAlbum({ service: "spotify", id }));
}

export function playRefs(play: Play, associations: LikeAssociations | null): PlayRefs {
  const trackId = spotifyTrack.exec(play.uri)?.[1];
  if (!associations || trackId === undefined) {
    return {};
  }
  const like = associations.likes.get(trackId);
  const artistRefs = like
    ? artistRefsFor({ trackId, artist: play.artist }, associations.index, associations.hidden)
    : [];
  const albumRef = albumRefFor(play, like, associations);
  if (artistRefs.length > 0) {
    return albumRef ? { artistRefs, albumRef } : { artistRefs };
  }
  return albumRef ? { albumRef } : {};
}

export function withAlbumRankRefs<
  T extends { readonly title: string; readonly detail: string; readonly sample: string | null },
>(
  ranks: ReadonlyArray<T>,
  associations: LikeAssociations | null,
): ReadonlyArray<T & Pick<PlayRefs, "albumRef">> {
  return ranks.map((rank) => {
    const { albumRef } = playRefs(
      { uri: rank.sample ?? "", artist: rank.detail, album: rank.title },
      associations,
    );
    return albumRef ? { ...rank, albumRef } : rank;
  });
}

export function withPlayRefs<
  T extends { readonly uri: string; readonly artist: string; readonly album: string },
>(plays: ReadonlyArray<T>, associations: LikeAssociations | null): ReadonlyArray<T & PlayRefs> {
  if (!associations) {
    return plays;
  }
  return plays.map((play) => ({ ...play, ...playRefs(play, associations) }));
}
