import { Schema } from "effect";
import { expect, it } from "vitest";
import { ArtistCandidate, ArtistGuess, inferredArtistTags } from "./library-tag-inference";
import { emptyTagSnapshot, resolveTags, TagAssignment } from "./library-tags";

it("accepts only independently sourced identities, never Spotify catalogue URLs", () => {
  expect(
    Schema.is(ArtistCandidate)({
      name: "Artist",
      source: "https://open.spotify.com/artist/example",
    }),
  ).toBe(false);
  expect(
    Schema.is(ArtistCandidate)({ name: "Artist", source: "https://artist.bandcamp.com/" }),
  ).toBe(true);
});

it("prefers a source-backed collaborator over an estimated lead artist", () => {
  const estimate = TagAssignment.make({
    broad: ["Electronic"],
    sounds: [],
    basis: "artist-associated",
    sources: ["https://musicbrainz.org/artist/identity"],
    inferred: true,
    model: "jev-1.14.0",
  });
  const sourced = TagAssignment.make({
    broad: ["Jazz"],
    sounds: ["Free jazz"],
    basis: "artist-associated",
    sources: ["https://artist.bandcamp.com/"],
  });
  const item = {
    title: "Track",
    artist: "Lead, Guest",
    album: "Album",
    url: null,
    artistRefs: [{ name: "Lead" }, { name: "Guest" }],
  };
  expect(
    resolveTags(item, "track", {
      ...emptyTagSnapshot,
      subjects: { "artist:lead": estimate, "artist:guest": sourced },
    }),
  ).toEqual(sourced);
  expect(
    resolveTags(item, "track", {
      ...emptyTagSnapshot,
      subjects: { "artist:lead": estimate },
    }),
  ).toEqual(estimate);
  expect(Schema.is(TagAssignment)({ ...estimate, model: undefined })).toBe(false);
  expect(Schema.is(TagAssignment)({ ...sourced, model: "jev-1.14.0" })).toBe(false);
});
it("marks approximate broad guesses and does not invent fine subgenres", () => {
  const guess = ArtistGuess.make({
    name: "Artist",
    source: "https://musicbrainz.org/artist/identity",
    model: "jev-1.14.0",
    known: 0.8,
    family: "electronic",
    probability: 0.5,
  });
  expect(inferredArtistTags(guess)).toMatchObject({
    broad: ["Electronic"],
    sounds: [],
    inferred: true,
  });
  expect(inferredArtistTags({ ...guess, known: 0.1 })).toBeNull();
  expect(inferredArtistTags({ ...guess, known: 0.69 })).toBeNull();
  expect(inferredArtistTags({ ...guess, probability: 0.49 })).toBeNull();
});
