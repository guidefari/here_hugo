import { Schema } from "effect";
import type { LikedSnapshot } from "./liked-metadata";

const SpotifyId = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9]{22}$/));
export const ArtistCredit = Schema.Struct({
  id: SpotifyId,
  name: Schema.String.check(Schema.isPattern(/\S/)),
});
export const ArtistCredits = Schema.NonEmptyArray(ArtistCredit).check(
  Schema.makeFilter(
    (credits) => new Set(credits.map((credit) => credit.id)).size === credits.length,
  ),
);
export const ArtistCreditSource = Schema.Array(
  Schema.Struct({ trackId: SpotifyId, artists: ArtistCredits }),
);
export const ArtistCreditCapturedAt = Schema.Int.check(
  Schema.isBetween({ minimum: 0, maximum: 8_640_000_000_000_000 }),
);
export const ArtistCreditIndex = Schema.Struct({
  version: Schema.Literal(1),
  capturedAt: ArtistCreditCapturedAt,
  tracks: Schema.Record(Schema.String, ArtistCredits).check(
    Schema.makeFilter((tracks) => Object.keys(tracks).every(Schema.is(SpotifyId))),
  ),
});
export const artistCreditsKey = "spotify:artist-credits:v1";

export function buildArtistCreditIndex(
  current: LikedSnapshot,
  source: typeof ArtistCreditSource.Type,
  capturedAt: typeof ArtistCreditCapturedAt.Type,
) {
  const indexed = new Map<string, (typeof ArtistCreditSource.Type)[number]>();
  const conflicting = new Set<string>();
  let duplicateSourceRows = 0;
  for (const row of source) {
    const previous = indexed.get(row.trackId);
    if (previous) {
      duplicateSourceRows += 1;
      if (JSON.stringify(previous.artists) !== JSON.stringify(row.artists)) {
        conflicting.add(row.trackId);
      }
    } else {
      indexed.set(row.trackId, row);
    }
  }
  const seen = new Set<string>();
  const duplicateCurrent = new Set<string>();
  const tracks: Record<string, typeof ArtistCredits.Type> = {};
  let missing = 0;
  let mismatched = 0;
  let matched = 0;
  let credits = 0;
  for (const track of current.tracks) {
    if (seen.has(track.trackId)) {
      duplicateCurrent.add(track.trackId);
      continue;
    }
    seen.add(track.trackId);
    const row = indexed.get(track.trackId);
    if (!row) {
      missing += 1;
      continue;
    }
    if (conflicting.has(track.trackId)) {
      continue;
    }
    if (track.artist !== row.artists.map((artist) => artist.name).join(", ")) {
      mismatched += 1;
      continue;
    }
    const [first, ...rest] = row.artists;
    tracks[track.trackId] = [
      { id: first.id, name: first.name },
      ...rest.map(({ id, name }) => ({ id, name })),
    ];
    matched += 1;
    credits += row.artists.length;
  }
  const coverage = {
    currentTracks: current.tracks.length,
    sourceRows: source.length,
    sourceTracks: indexed.size,
    duplicateSourceRows,
    duplicateCurrentIds: duplicateCurrent.size,
    conflictingSourceIds: conflicting.size,
    missing,
    mismatched,
    matched,
    credits,
    sourceOutsideCurrent: [...indexed.keys()].filter((id) => !seen.has(id)).length,
  };
  if (conflicting.size > 0 || duplicateCurrent.size > 0) {
    return { coverage, index: null };
  }
  const index: typeof ArtistCreditIndex.Type = { version: 1, capturedAt, tracks };
  return { coverage, index };
}
