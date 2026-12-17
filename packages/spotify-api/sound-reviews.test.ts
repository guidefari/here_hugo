import { expect, it } from "vitest";
import { Schema } from "effect";
import { PlaylistEvidence } from "./playlist-enrichment";
import { SoundReview, ReviewSubject, reviewedSound } from "./sound-reviews";

const evidence = Schema.decodeUnknownSync(PlaylistEvidence)({
  id: "one",
  title: "Xigaza selection",
  description: "",
  tracks: 2,
  samples: [{ position: 0, title: "Track One", artists: [{ name: "Bearcubs" }], album: null }],
});
const review = Schema.decodeUnknownSync(SoundReview)({
  playlistId: "one",
  sound: "Electronica",
  subject: { _tag: "Artist", name: "Bearcubs" },
  sourceUrl: "https://www.musicradar.com/news/bearcubs-interview",
  reason: "Artist interview",
});
it("applies artist evidence only when that artist is present in the playlist", () => {
  expect(reviewedSound(evidence, review)[0]).toMatchObject({
    id: "electronica",
    scope: "contains",
    support: 1,
  });
  expect(
    reviewedSound(evidence, { ...review, subject: { _tag: "Artist", name: "Another Artist" } }),
  ).toEqual([]);
  expect(reviewedSound({ ...evidence, id: "two" }, review)).toEqual([]);
});
it("requires exact recording identity and never upgrades an artist association to a playlist verdict", () => {
  const recording = {
    ...review,
    subject: Schema.decodeUnknownSync(ReviewSubject)({
      _tag: "Recording",
      title: "Track One",
      artist: "Bearcubs",
    }),
  };
  expect(reviewedSound(evidence, recording)[0]).toMatchObject({
    basis: "recording-associated",
    scope: "contains",
  });
  expect(
    reviewedSound(evidence, {
      ...recording,
      subject: { _tag: "Recording", title: "Another Track", artist: "Bearcubs" },
    }),
  ).toEqual([]);
});
it("keeps a researched curator declaration tied to the actual title", () => {
  const declaration = Schema.decodeUnknownSync(SoundReview)({
    ...review,
    sound: "Xigaza",
    subject: { _tag: "PlaylistTitle", phrase: "Xigaza" },
  });
  expect(reviewedSound(evidence, declaration)[0]).toMatchObject({
    id: "xigaza",
    scope: "playlist",
    support: 0,
  });
  expect(reviewedSound({ ...evidence, title: "Something else" }, declaration)).toEqual([]);
});
it("requires a stable artist identity for reviews shared across playlists", () => {
  const global = Schema.decodeUnknownSync(SoundReview)({
    sound: "Electronica",
    subject: { _tag: "Artist", name: "Bearcubs", spotifyId: "artist-one" },
    sourceUrl: review.sourceUrl,
    reason: "Artist interview",
  });
  const identified = {
    ...evidence,
    samples: evidence.samples.map((track) => ({
      ...track,
      artists: [{ id: "artist-one", name: "Bearcubs" }],
    })),
  };
  expect(reviewedSound(identified, global)[0]).toMatchObject({
    support: 1,
    scope: "contains",
    basis: "artist-associated",
  });
  expect(reviewedSound(evidence, global)).toEqual([]);
  expect(
    reviewedSound(
      {
        ...identified,
        samples: identified.samples.map((track) => ({
          ...track,
          artists: [{ id: "different", name: "Bearcubs" }],
        })),
      },
      global,
    ),
  ).toEqual([]);
  expect(Schema.is(SoundReview)({ ...global, subject: { _tag: "Artist", name: "Bearcubs" } })).toBe(
    false,
  );
  expect(Schema.is(SoundReview)({ ...global, sourceUrl: "http://example.com/source" })).toBe(false);
  expect(Schema.is(SoundReview)({ ...global, sound: "Unverified invented genre" })).toBe(false);
});
