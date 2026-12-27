import { Schema } from "effect";
import { LibraryAlbumRef, LibraryArtistRef } from "./saved-library";

export const playThresholdMs = 30_000;
export const countsAsPlay = (ms: number | null) => ms === null || ms >= playThresholdMs;
export const albumListen = { songs: 3, gapMs: 30 * 60_000 };
export const liveFrom = Date.UTC(2026, 11, 13);
export const ListeningDays = Schema.Literals(["7", "30", "90"]);
export const ListeningCursor = Schema.Struct({
  at: Schema.Int,
  uri: Schema.String,
  until: Schema.Int,
});
export const ListeningVisibility = Schema.Struct({
  tracks: Schema.Array(Schema.String),
  artists: Schema.Array(Schema.String),
  albums: Schema.Array(Schema.Struct({ artist: Schema.String, album: Schema.String })),
});
export const visibleListening: typeof ListeningVisibility.Type = {
  tracks: [],
  artists: [],
  albums: [],
};
export const ListeningPlay = Schema.Struct({
  playedAt: Schema.Int,
  uri: Schema.String,
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
  url: Schema.optionalKey(Schema.String),
  label: Schema.optionalKey(Schema.String),
  albumRef: Schema.optionalKey(LibraryAlbumRef),
  artistRefs: Schema.optionalKey(Schema.Array(LibraryArtistRef)),
});
export const ListeningRank = Schema.Struct({
  title: Schema.String,
  detail: Schema.String,
  uri: Schema.NullOr(Schema.String),
  sample: Schema.NullOr(Schema.String),
  plays: Schema.Int,
  listens: Schema.optionalKey(Schema.Int),
  url: Schema.optionalKey(Schema.String),
  albumRef: Schema.optionalKey(LibraryAlbumRef),
  artistRefs: Schema.optionalKey(Schema.Array(LibraryArtistRef)),
});
export const ForgottenAlbum = Schema.Struct({ ...ListeningRank.fields, last: Schema.Int });
export const forgottenPicks = 24;
export const ForgottenPage = Schema.Struct({
  albums: Schema.Array(ForgottenAlbum),
});
export const ListeningSummary = Schema.Struct({
  plays: Schema.Int,
  tracks: Schema.Int,
  artists: Schema.Int,
  albums: Schema.Int,
  firstAt: Schema.NullOr(Schema.Int),
});
export const ListeningHealth = Schema.Struct({
  lastSuccessAt: Schema.NullOr(Schema.Int),
  coverageWarningAt: Schema.NullOr(Schema.Int),
});
export const AppleRecent = Schema.Struct({
  checkedAt: Schema.Int,
  songs: Schema.Array(
    Schema.Struct({
      id: Schema.String.check(Schema.isPattern(/^[0-9]+$/)),
      title: Schema.String,
      artist: Schema.String,
      album: Schema.String,
      artwork: Schema.NullOr(
        Schema.String.check(
          Schema.isPattern(/^https:\/\/[a-z0-9-]+\.mzstatic\.com\/image\/[a-zA-Z0-9_.%/-]+$/),
        ),
      ),
      url: Schema.String.check(
        Schema.isPattern(/^https:\/\/music\.apple\.com\/[a-z]{2}\/song\/[0-9]+$/),
      ),
    }),
  ).check(Schema.isMaxLength(30)),
});
export const ListeningArchivePage = Schema.Struct({
  apple: Schema.optionalKey(AppleRecent),
  until: Schema.Int,
  recent: Schema.Array(ListeningPlay),
  nextCursor: Schema.NullOr(Schema.String),
  health: ListeningHealth,
  artwork: Schema.Record(Schema.String, Schema.String),
});
export const ListeningPage = Schema.Struct({
  ...ListeningArchivePage.fields,
  days: ListeningDays,
  summary: ListeningSummary,
  artists: Schema.Array(ListeningRank),
  albums: Schema.Array(ListeningRank),
  tracks: Schema.Array(ListeningRank),
});

export function listeningLink(uri: string | null) {
  if (!uri || !/^spotify:track:[a-zA-Z0-9]{22}$/.test(uri)) {
    return null;
  }
  return `https://open.spotify.com/track/${uri.slice(14)}`;
}

export function hiddenListeningTrack(
  track: { readonly url: string | null; readonly artist: string; readonly album: string },
  hidden: typeof ListeningVisibility.Type,
) {
  return (
    hidden.artists.includes(track.artist) ||
    hidden.albums.some((album) => album.artist === track.artist && album.album === track.album) ||
    hidden.tracks.some((uri) => {
      const link = listeningLink(uri);
      return link !== null && link === track.url;
    })
  );
}

export const EntityKind = Schema.Literals(["artists", "albums", "tracks"]);
export const EntityCursor = Schema.Struct({
  listens: Schema.optionalKey(Schema.Int),
  plays: Schema.Int,
  key: Schema.String,
  until: Schema.Int,
});
export const entityPageSize = 20;
export const EntityPage = Schema.Struct({
  kind: EntityKind,
  month: Schema.String,
  plays: Schema.Int,
  total: Schema.Int,
  items: Schema.Array(ListeningRank),
  nextCursor: Schema.NullOr(Schema.String),
  earliest: Schema.NullOr(Schema.Int),
  artwork: Schema.Record(Schema.String, Schema.String),
});

export function monthRange(month: string, offsetMinutes: number) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const index = Number(match[2]) - 1;
  if (year < 2000 || year > 2100) {
    return null;
  }
  const shift = offsetMinutes * 60_000;
  return { from: Date.UTC(year, index, 1) - shift, to: Date.UTC(year, index + 1, 1) - shift };
}
