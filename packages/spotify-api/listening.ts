import { Schema } from "effect";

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
});
export const ListeningRank = Schema.Struct({
  title: Schema.String,
  detail: Schema.String,
  uri: Schema.NullOr(Schema.String),
  plays: Schema.Int,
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
export const ListeningPage = Schema.Struct({
  days: ListeningDays,
  until: Schema.Int,
  summary: ListeningSummary,
  recent: Schema.Array(ListeningPlay),
  nextCursor: Schema.NullOr(Schema.String),
  artists: Schema.Array(ListeningRank),
  albums: Schema.Array(ListeningRank),
  tracks: Schema.Array(ListeningRank),
  health: ListeningHealth,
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
