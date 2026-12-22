import { Schema } from "effect";
import { expect, it } from "vitest";
import {
  ArtistCreditIndex,
  ArtistCreditSource,
  ArtistCredits,
  buildArtistCreditIndex,
} from "./artist-credits";
import { LikedSnapshot } from "./liked-metadata";

const id = (value: number) => String(value).padStart(22, "0");
const source = (value: unknown) => Schema.decodeUnknownSync(ArtistCreditSource)(value);
const snapshot = (...artists: ReadonlyArray<string>) =>
  LikedSnapshot.make({
    checked: 10,
    completed: 9,
    tracks: artists.map((artist, index) => ({
      trackId: id(index + 1),
      artist,
      title: "Private title",
      album: "Private album",
      savedAt: index,
      durationMs: 1234,
    })),
  });

it("retains comma names and per-track names for the same artist without mutating membership", () => {
  const current = snapshot("Earth, Wind & Fire, Guest", "Renamed artist", "Unknown", "Mismatch");
  const historical = source([
    {
      trackId: id(1),
      artists: [
        { id: id(11), name: "Earth, Wind & Fire" },
        { id: id(12), name: "Guest" },
      ],
      privateAccount: "discarded",
    },
    { trackId: id(2), artists: [{ id: id(11), name: "Renamed artist" }] },
    { trackId: id(4), artists: [{ id: id(14), name: "Other" }] },
    { trackId: id(5), artists: [{ id: id(15), name: "Unliked" }] },
  ]);
  const before = JSON.stringify({ current, historical });
  const built = buildArtistCreditIndex(current, historical, 100);
  expect(built.index).toEqual({
    version: 1,
    capturedAt: 100,
    tracks: {
      [id(1)]: [
        { id: id(11), name: "Earth, Wind & Fire" },
        { id: id(12), name: "Guest" },
      ],
      [id(2)]: [{ id: id(11), name: "Renamed artist" }],
    },
  });
  expect(built.coverage).toMatchObject({
    matched: 2,
    credits: 3,
    missing: 1,
    mismatched: 1,
    sourceOutsideCurrent: 1,
  });
  expect(Schema.is(ArtistCreditIndex)(built.index)).toBe(true);
  expect(JSON.stringify({ current, historical })).toBe(before);
  expect(JSON.stringify(built.index)).not.toMatch(/album|duration|savedAt|checked|account|title/i);
});

it("does not merge homonyms and accepts identical duplicate source rows with counts", () => {
  const rows = [
    { trackId: id(1), artists: [{ id: id(11), name: "Same name" }] },
    { trackId: id(2), artists: [{ id: id(12), name: "Same name" }] },
  ];
  const built = buildArtistCreditIndex(
    snapshot("Same name", "Same name"),
    source([...rows, ...rows]),
    1,
  );
  expect(built.index?.tracks[id(1)]).toEqual(rows[0]?.artists);
  expect(built.index?.tracks[id(2)]).toEqual(rows[1]?.artists);
  expect(built.coverage.duplicateSourceRows).toBe(2);
});

it("fails closed for conflicting source IDs, including outside current membership", () => {
  const rows = source([
    { trackId: id(2), artists: [{ id: id(11), name: "One" }] },
    { trackId: id(2), artists: [{ id: id(12), name: "One" }] },
  ]);
  const built = buildArtistCreditIndex(snapshot("One"), rows, 1);
  expect(built.index).toBeNull();
  expect(built.coverage.conflictingSourceIds).toBe(1);
});

it("fails closed for duplicated current track IDs and rejects reordered display joins", () => {
  const current = snapshot("B, A");
  const rows = source([
    {
      trackId: id(1),
      artists: [
        { id: id(11), name: "A" },
        { id: id(12), name: "B" },
      ],
    },
  ]);
  expect(buildArtistCreditIndex(current, rows, 1).coverage.mismatched).toBe(1);
  const duplicated = { ...current, tracks: [...current.tracks, ...current.tracks] };
  const built = buildArtistCreditIndex(duplicated, rows, 1);
  expect(built.index).toBeNull();
  expect(built.coverage.duplicateCurrentIds).toBe(1);
});

it.each([
  { credits: [] },
  { credits: [{ id: "bad", name: "Artist" }] },
  { credits: [{ id: id(1), name: "" }] },
  { credits: [{ id: id(1), name: "   " }] },
  { credits: [{ id: id(1), name: 123 }] },
  {
    credits: [
      { id: id(1), name: "Artist" },
      { id: id(1), name: "Other" },
    ],
  },
])("rejects invalid or ambiguous credit lists", ({ credits }) => {
  expect(() => Schema.decodeUnknownSync(ArtistCredits)(credits)).toThrow();
});

it("rejects invalid track IDs, empty index credits and invalid capture times", () => {
  expect(() => source([{ trackId: "bad", artists: [{ id: id(1), name: "A" }] }])).toThrow();
  const decode = Schema.decodeUnknownSync(ArtistCreditIndex);
  expect(() => decode({ version: 1, capturedAt: 1, tracks: { [id(1)]: [] } })).toThrow();
  expect(() =>
    decode({ version: 1, capturedAt: 1, tracks: { bad: [{ id: id(1), name: "A" }] } }),
  ).toThrow();
  expect(() => decode({ version: 1, capturedAt: -1, tracks: {} })).toThrow();
  expect(() => decode({ version: 1, capturedAt: 1.5, tracks: {} })).toThrow();
});
