import { Schema } from "effect";
import {
  LibraryAlbumRef,
  LibraryArtistRef,
  LibraryService,
} from "../../../packages/spotify-api/saved-library";

export const recentlySavedPicks = 24;
export const recentlySavedWindowDays = 90;

export const RecentSavedDateKind = Schema.Literals(["saved", "seen"]);
export type RecentSavedDateKind = typeof RecentSavedDateKind.Type;

export const RecentSavedAlbum = Schema.Struct({
  key: Schema.String,
  title: Schema.String,
  artist: Schema.String,
  services: Schema.NonEmptyArray(LibraryService),
  savedAlbum: Schema.Boolean,
  recentSongs: Schema.Int,
  totalSongs: Schema.Int,
  isNew: Schema.Boolean,
  latestAt: Schema.Int,
  dateKind: RecentSavedDateKind,
  playsSince: Schema.NullOr(Schema.Int),
  url: Schema.NullOr(Schema.String),
  image: Schema.NullOr(Schema.String),
  sample: Schema.NullOr(Schema.String),
  albumRef: Schema.optionalKey(LibraryAlbumRef),
  artistRefs: Schema.optionalKey(Schema.Array(LibraryArtistRef)),
});
export type RecentSavedAlbum = typeof RecentSavedAlbum.Type;

export const RecentSavedArtist = Schema.Struct({
  key: Schema.String,
  name: Schema.String,
  services: Schema.NonEmptyArray(LibraryService),
  recentSongs: Schema.Int,
  totalSongs: Schema.Int,
  recentAlbums: Schema.Int,
  firstEver: Schema.Boolean,
  previousSaveAt: Schema.NullOr(Schema.Int),
  latestAt: Schema.Int,
  dateKind: RecentSavedDateKind,
  playsSince: Schema.NullOr(Schema.Int),
  url: Schema.NullOr(Schema.String),
  image: Schema.NullOr(Schema.String),
  sample: Schema.NullOr(Schema.String),
  albumRef: Schema.optionalKey(LibraryAlbumRef),
  artistRef: Schema.optionalKey(LibraryArtistRef),
});
export type RecentSavedArtist = typeof RecentSavedArtist.Type;

export const RecentlySavedPage = Schema.Struct({
  windowDays: Schema.Int,
  albums: Schema.Array(RecentSavedAlbum),
  artists: Schema.Array(RecentSavedArtist),
});
export type RecentlySavedPage = typeof RecentlySavedPage.Type;
