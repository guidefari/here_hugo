import { Schema } from "effect";
import type { TagAssignment } from "./library-tags";
import { normalizeMusicName } from "./music-matching";

export const broadFamilies = {
  electronic: "Electronic",
  hiphop: "Hip-hop",
  jazz: "Jazz",
  soul: "Soul / funk / R&B",
  rockpop: "Rock & pop",
  classical: "Classical",
  folk: "Folk & traditional",
  reggae: "Reggae & dub",
};
export const Family = Schema.Literals([
  "electronic",
  "hiphop",
  "jazz",
  "soul",
  "rockpop",
  "classical",
  "folk",
  "reggae",
]);
const Probability = Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 1 }));
export const ArtistCandidate = Schema.Struct({
  name: Schema.NonEmptyString,
  source: Schema.String.check(
    Schema.isPattern(
      /^https:\/\/(?:musicbrainz\.org\/artist\/|(?:www\.)?wikidata\.org\/entity\/|music\.apple\.com\/|[a-z0-9-]+\.bandcamp\.com\/)/,
    ),
  ),
});
export type ArtistCandidate = typeof ArtistCandidate.Type;
export const ArtistGuess = Schema.Struct({
  ...ArtistCandidate.fields,
  model: Schema.String.check(Schema.isPattern(/^jev-/)),
  known: Probability,
  family: Family,
  probability: Probability,
});
export type ArtistGuess = typeof ArtistGuess.Type;

export function inferredArtistTags(guess: ArtistGuess): TagAssignment | null {
  if (guess.known < 0.7 || guess.probability < 0.5) {
    return null;
  }
  return {
    broad: [broadFamilies[guess.family]],
    sounds: [],
    basis: "artist-associated",
    sources: [guess.source],
    inferred: true,
    model: guess.model,
  };
}

export const artistTagKey = (name: string) => `artist:${normalizeMusicName(name)}`;
