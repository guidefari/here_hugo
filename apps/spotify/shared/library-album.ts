import { Schema } from "effect";
import { BandcampAlbumLink } from "../../../packages/spotify-api/bandcamp";
import {
  LibraryAlbumRef,
  LibraryArtistRef,
  LibraryItem,
} from "../../../packages/spotify-api/saved-library";

export const AlbumTarget = LibraryAlbumRef;

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

export const LibraryAlbumPage = Schema.Struct({
  ...AlbumTarget.fields,
  title: Schema.NonEmptyString,
  credits: Schema.Array(Schema.String),
  artistRefs: Schema.optionalKey(Schema.Array(LibraryArtistRef)),
  url: Schema.String.check(
    Schema.isPattern(/^https:\/\/open\.spotify\.com\/album\/[a-zA-Z0-9]{22}$/),
  ),
  bandcampUrl: Schema.optionalKey(BandcampAlbumLink),
  image: Schema.NullOr(Schema.String),
  revision: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)),
  total: Count,
  offset: Count,
  items: Schema.Array(LibraryItem),
  nextOffset: Schema.NullOr(Count),
});
