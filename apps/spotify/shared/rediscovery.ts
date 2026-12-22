import { Schema } from "effect";
import { LibraryAlbumRef, LibraryArtistRef } from "../../../packages/spotify-api/saved-library";

export const ForgottenTrack = Schema.Struct({
  uri: Schema.String,
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
  plays: Schema.Int,
  last: Schema.Int,
  albumRef: Schema.optionalKey(LibraryAlbumRef),
  artistRefs: Schema.optionalKey(Schema.Array(LibraryArtistRef)),
});

export const RepeatStreak = Schema.Struct({
  uri: Schema.String,
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
  plays: Schema.Int,
  day: Schema.String,
  albumRef: Schema.optionalKey(LibraryAlbumRef),
  artistRefs: Schema.optionalKey(Schema.Array(LibraryArtistRef)),
});

export const ListeningEra = Schema.Struct({
  year: Schema.Int,
  plays: Schema.Int,
  hours: Schema.Number,
  topArtist: Schema.String,
  topAlbum: Schema.String,
  topAlbumArtist: Schema.String,
  sample: Schema.String,
  albumRef: Schema.optionalKey(LibraryAlbumRef),
});

export const RediscoveryPage = Schema.Struct({
  tracks: Schema.Array(ForgottenTrack),
  streaks: Schema.Array(RepeatStreak),
  eras: Schema.Array(ListeningEra),
});

export type ForgottenTrack = typeof ForgottenTrack.Type;
export type RepeatStreak = typeof RepeatStreak.Type;
export type ListeningEra = typeof ListeningEra.Type;
export type RediscoveryPage = typeof RediscoveryPage.Type;
