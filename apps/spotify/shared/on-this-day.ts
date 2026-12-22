import { Schema } from "effect";
import { LibraryAlbumRef, LibraryArtistRef } from "../../../packages/spotify-api/saved-library";

export const OnThisDayAlbum = Schema.Struct({
  title: Schema.String,
  detail: Schema.String,
  sample: Schema.String,
  plays: Schema.Int,
  albumRef: Schema.optionalKey(LibraryAlbumRef),
  artistRefs: Schema.optionalKey(Schema.Array(LibraryArtistRef)),
});

export const OnThisDayYear = Schema.Struct({
  year: Schema.Int,
  day: Schema.String,
  plays: Schema.Int,
  albums: Schema.Array(OnThisDayAlbum),
});

export const OnThisDayPage = Schema.Struct({
  monthDay: Schema.String,
  zone: Schema.String,
  years: Schema.Array(OnThisDayYear),
});

export type OnThisDayAlbum = typeof OnThisDayAlbum.Type;
export type OnThisDayYear = typeof OnThisDayYear.Type;
export type OnThisDayPage = typeof OnThisDayPage.Type;
