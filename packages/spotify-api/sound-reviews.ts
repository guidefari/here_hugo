import { Schema } from "effect";
import { canonicalSound, SoundSourceUrl } from "./playlist-enrichment";
import type { PlaylistEvidence, Sound } from "./playlist-enrichment";
import { normalizeMusicName } from "./music-matching";

export const ReviewSubject = Schema.Union([
  Schema.Struct({ _tag: Schema.Literal("PlaylistTitle"), phrase: Schema.String }),
  Schema.Struct({
    _tag: Schema.Literal("Artist"),
    name: Schema.String,
    spotifyId: Schema.optionalKey(Schema.NonEmptyString),
  }),
  Schema.Struct({ _tag: Schema.Literal("Recording"), title: Schema.String, artist: Schema.String }),
]);
export const SoundReview = Schema.Struct({
  playlistId: Schema.optionalKey(Schema.NonEmptyString),
  sound: Schema.String,
  subject: ReviewSubject,
  sourceUrl: SoundSourceUrl,
  reason: Schema.NonEmptyString,
}).check(
  Schema.makeFilter(
    (review) =>
      !!canonicalSound(review.sound) &&
      (review.playlistId !== undefined ||
        (review.subject._tag === "Artist" && review.subject.spotifyId !== undefined)),
  ),
);
export function reviewedSound(
  evidence: typeof PlaylistEvidence.Type,
  review: typeof SoundReview.Type,
): ReadonlyArray<typeof Sound.Type> {
  if (review.playlistId !== undefined && evidence.id !== review.playlistId) {
    return [];
  }
  const sound = canonicalSound(review.sound);
  if (!sound) {
    return [];
  }
  const subject = review.subject;
  let support = 0;
  let scope: typeof Sound.Type.scope = "contains";
  let basis: typeof Sound.Type.basis = "artist-associated";
  if (subject._tag === "PlaylistTitle") {
    const title = ` ${normalizeMusicName(evidence.title)} `;
    if (!title.includes(` ${normalizeMusicName(subject.phrase)} `)) {
      return [];
    }
    scope = "playlist";
    basis = "curator-declared";
  } else {
    support = evidence.samples.filter((track) => {
      if (subject._tag === "Artist") {
        return track.artists.some(
          (a) =>
            normalizeMusicName(a.name) === normalizeMusicName(subject.name) &&
            (subject.spotifyId === undefined || a.id === subject.spotifyId),
        );
      }
      return (
        normalizeMusicName(track.title) === normalizeMusicName(subject.title) &&
        track.artists.some((a) => normalizeMusicName(a.name) === normalizeMusicName(subject.artist))
      );
    }).length;
    if (support === 0) {
      return [];
    }
    if (subject._tag === "Recording") {
      basis = "recording-associated";
    }
  }
  return [{ ...sound, support, scope, basis, sources: [review.sourceUrl] }];
}
