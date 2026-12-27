import { Schema } from "effect";
import { TagState } from "./library-tags";

export const savedSearchLimit = 120;
export const savedPageSize = 20;
export const LibraryService = Schema.Literals(["spotify", "tidal", "apple_music", "bandcamp"]);
export const LibraryKind = Schema.Literals(["track", "album", "artist", "playlist"]);
export const SavedFilter = Schema.Struct({
  service: LibraryService,
  kind: LibraryKind,
  q: Schema.String,
});
export const savedInitial = SavedFilter.make({ service: "spotify", kind: "track", q: "" });

export const isSpotifyPlaylists = (filter: typeof SavedFilter.Type) =>
  filter.service === "spotify" && filter.kind === "playlist";

export function savedTrackUri(url: string | null) {
  const match = url?.match(/^https:\/\/open\.spotify\.com\/track\/([a-zA-Z0-9]{22})$/);
  return match ? `spotify:track:${match[1]}` : null;
}

const SavedAt = Schema.Int.pipe(
  Schema.check(Schema.isBetween({ minimum: 0, maximum: 8_640_000_000_000_000 })),
);
const TrackId = Schema.String.pipe(Schema.check(Schema.isPattern(/^[a-zA-Z0-9]{22}$/)));

export const LibraryAlbumRef = Schema.Struct({
  service: Schema.Literal("spotify"),
  id: TrackId,
});

export const LibraryArtistRef = Schema.Struct({
  service: Schema.Literal("spotify"),
  id: TrackId,
  name: Schema.String.check(Schema.isPattern(/\S/)),
});

export const SavedCursor = Schema.Struct({
  ...SavedFilter.fields,
  after: Schema.Union([
    Schema.Struct({
      savedAt: SavedAt,
      trackId: TrackId,
      rank: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 2 }))),
    }),
    Schema.Struct({ offset: Schema.Int.pipe(Schema.check(Schema.isGreaterThanOrEqualTo(0))) }),
  ]),
});
export const SavedTrack = Schema.Struct({
  trackId: TrackId,
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
  savedAt: SavedAt,
});
export const LibraryItem = Schema.Struct({
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
  url: Schema.NullOr(Schema.String),
  savedAt: Schema.NullOr(SavedAt),
  albumRef: Schema.optionalKey(Schema.NullOr(LibraryAlbumRef)),
  artistRefs: Schema.optionalKey(Schema.Array(LibraryArtistRef)),
  tags: Schema.optionalKey(TagState),
});
export const SavedPage = Schema.Struct({
  items: Schema.Array(LibraryItem),
  nextCursor: Schema.NullOr(Schema.String),
  artwork: Schema.Record(Schema.String, Schema.String),
  total: Schema.optionalKey(Schema.Int),
  tagStatus: Schema.optionalKey(Schema.Literals(["ready", "unavailable"])),
});
