import { Schema } from "effect";
import { SavedTrack } from "./saved-library";

const fields = {
  albumId: Schema.optionalKey(Schema.NullOr(SavedTrack.fields.trackId)),
  durationMs: Schema.optionalKey(Schema.NullOr(Schema.Int)),
  isrc: Schema.optionalKey(Schema.NullOr(Schema.String)),
};

export const LikedTrack = Schema.Struct({ ...SavedTrack.fields, ...fields });
export type LikedTrack = typeof LikedTrack.Type;

export const LikedSnapshot = Schema.Struct({
  checked: Schema.Int,
  completed: Schema.Int,
  tracks: Schema.Array(LikedTrack),
});
export type LikedSnapshot = typeof LikedSnapshot.Type;

export const Metadata = Schema.Struct({ trackId: SavedTrack.fields.trackId, ...fields });
export type Metadata = typeof Metadata.Type;
type MutableMetadata = { -readonly [Key in keyof Metadata]: Metadata[Key] };

function fillMetadata(current: Metadata, source: Metadata | undefined): Metadata {
  const albumId = current.albumId === undefined ? source?.albumId : current.albumId;
  const durationMs = current.durationMs === undefined ? source?.durationMs : current.durationMs;
  const isrc = current.isrc === undefined ? source?.isrc : current.isrc;
  const filled: MutableMetadata = { trackId: current.trackId };
  if (albumId !== undefined) {
    filled.albumId = albumId;
  }
  if (durationMs !== undefined) {
    filled.durationMs = durationMs;
  }
  if (isrc !== undefined) {
    filled.isrc = isrc;
  }
  return filled;
}

export function reuseLikedMetadata(
  snapshot: typeof LikedSnapshot.Type,
  sources: ReadonlyArray<ReadonlyArray<typeof Metadata.Type>>,
): typeof LikedSnapshot.Type {
  const indexed = new Map<string, Metadata>();
  for (const source of sources) {
    for (const metadata of source) {
      indexed.set(metadata.trackId, fillMetadata(metadata, indexed.get(metadata.trackId)));
    }
  }
  return {
    ...snapshot,
    tracks: snapshot.tracks.map((track) => ({
      ...track,
      ...fillMetadata(track, indexed.get(track.trackId)),
    })),
  };
}
