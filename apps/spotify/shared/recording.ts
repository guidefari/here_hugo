import { Schema } from "effect";
import { LibraryAlbumRef, LibraryArtistRef } from "../../../packages/spotify-api/saved-library";

const Edition = Schema.Struct({
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
  label: Schema.optionalKey(Schema.NonEmptyString),
  albumRef: Schema.optionalKey(LibraryAlbumRef),
  artistRefs: Schema.optionalKey(Schema.Array(LibraryArtistRef)),
  url: Schema.String.check(
    Schema.isPattern(
      /^https:\/\/(?:open\.spotify\.com\/track\/[a-zA-Z0-9]{22}|music\.apple\.com\/[a-z]{2}\/song\/[1-9]\d*)$/,
    ),
  ),
});
const optionalCount = Schema.NullOr(Schema.Int);
export const RecordingPage = Schema.Struct({
  title: Schema.String,
  artist: Schema.String,
  image: Schema.NullOr(Schema.String),
  primaryAlbum: Schema.optionalKey(Schema.String),
  primaryAlbumRef: Schema.optionalKey(LibraryAlbumRef),
  primaryArtistRefs: Schema.optionalKey(Schema.Array(LibraryArtistRef)),
  editions: Schema.Array(Edition),
  plays: Schema.Int,
  first: optionalCount,
  last: optionalCount,
  months: Schema.Array(Schema.Struct({ month: Schema.String, plays: Schema.Int })),
  measuredMs: optionalCount,
  measured: optionalCount,
  qualified: optionalCount,
  playlists: Schema.NullOr(
    Schema.Array(Schema.Struct({ title: Schema.String, url: Schema.String })),
  ),
});
