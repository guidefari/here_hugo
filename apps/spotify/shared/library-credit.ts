import { Schema } from "effect";
import { BandcampAlbumLink } from "../../../packages/spotify-api/bandcamp";
import {
  LibraryAlbumRef,
  LibraryArtistRef,
  LibraryItem,
} from "../../../packages/spotify-api/saved-library";

const Name = Schema.NonEmptyString.check(Schema.isMaxLength(300));
const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

export const CreditTarget = Schema.Struct({
  artist: Name,
  album: Schema.NullOr(Name),
});

export const CreditTrack = Schema.Struct({
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
  url: Schema.NullOr(Schema.String),
  artwork: Schema.optionalKey(Schema.String),
  plays: Count,
  last: Schema.NullOr(Schema.Number),
});

export const LibraryCreditPage = Schema.Struct({
  ...CreditTarget.fields,
  albumCredits: Schema.optionalKey(Schema.Array(Schema.String)),
  bandcampUrl: Schema.optionalKey(BandcampAlbumLink),
  confirmedArtists: Schema.Array(LibraryArtistRef),
  confirmedAlbums: Schema.Array(LibraryAlbumRef),
  history: Schema.Struct({
    plays: Count,
    first: Schema.NullOr(Schema.Number),
    last: Schema.NullOr(Schema.Number),
    tracks: Schema.Array(CreditTrack),
  }),
  savedTotal: Count,
  items: Schema.Array(LibraryItem),
  revision: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)),
  offset: Count,
  nextOffset: Schema.NullOr(Count),
});
