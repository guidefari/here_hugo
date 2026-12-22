import { Schema } from "effect";
import {
  LibraryAlbumRef,
  LibraryArtistRef,
  LibraryItem,
} from "../../../packages/spotify-api/saved-library";

export const ArtistTarget = Schema.Struct({
  service: LibraryArtistRef.fields.service,
  id: LibraryArtistRef.fields.id,
});

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

export const LibraryArtistPage = Schema.Struct({
  ...ArtistTarget.fields,
  name: LibraryArtistRef.fields.name,
  url: Schema.String.check(
    Schema.isPattern(/^https:\/\/open\.spotify\.com\/artist\/[a-zA-Z0-9]{22}$/),
  ),
  totalSongs: Count,
  albums: Schema.Array(
    Schema.Struct({
      ref: LibraryAlbumRef,
      title: Schema.NonEmptyString,
      savedSongs: Count,
    }),
  ),
  collaborators: Schema.Array(
    Schema.Struct({
      ref: LibraryArtistRef,
      savedSongs: Count,
    }),
  ),
  items: Schema.Array(LibraryItem),
  revision: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)),
  offset: Count,
  nextOffset: Schema.NullOr(Count),
});
