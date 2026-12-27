import { Schema } from "effect";
import { expect, it } from "vitest";
import { emptyTagSnapshot, ownerTags, resolveTags, tagSubjectKeys, TagSet } from "./library-tags";
import { genresToTags } from "./library-tag-genres";

const item = {
  title: "Track",
  artist: "Artist",
  album: "Release",
  url: "https://example.com/track",
};
const artist = {
  broad: ["Electronic"],
  sounds: ["House"],
  basis: "artist-associated" as const,
  sources: ["https://example.com/artist"],
};
const release = {
  broad: ["Electronic"],
  sounds: ["Dub techno"],
  basis: "artist-declared" as const,
  sources: ["https://example.com/release"],
};

it("prefers exact recording and release declarations over artist-wide associations", () => {
  const keys = tagSubjectKeys(item, "track");
  const snapshot = {
    ...emptyTagSnapshot,
    subjects: { "artist:artist": artist, [keys[2] ?? ""]: release },
  };
  expect(resolveTags(item, "track", snapshot)).toEqual(release);
  expect(resolveTags({ ...item, album: "Other release" }, "track", snapshot)).toEqual(artist);
  expect(resolveTags(item, "playlist", snapshot)).toBeNull();
});

it("reuses exact credited release metadata across providers without asserting edition equivalence", () => {
  const key =
    tagSubjectKeys({ ...item, title: "Release" }, "album").find((value) =>
      value.startsWith("album:"),
    ) ?? "";
  const snapshot = { ...emptyTagSnapshot, subjects: { [key]: release } };
  expect(
    resolveTags(
      { ...item, title: "Release", url: "https://other.example/album" },
      "album",
      snapshot,
    ),
  ).toEqual(release);
});

it("supports empty owner overrides, deduplicates tags and rejects oversized values", () => {
  expect(ownerTags({ broad: [], sounds: [] })).toMatchObject({
    broad: [],
    sounds: [],
    basis: "owner",
  });
  expect(ownerTags({ broad: [" Jazz ", "jazz"], sounds: ["Free jazz"] }).broad).toEqual(["jazz"]);
  expect(Schema.decodeUnknownOption(TagSet)({ broad: ["a".repeat(81)], sounds: [] })._tag).toBe(
    "None",
  );
});

it("keeps source subgenre specificity and does not turn place names into sounds", () => {
  const tags = genresToTags(["Dub Techno", "hypnagogic pop", "London", "South Africa"]);
  expect(tags.sounds).toEqual(["Dub techno", "hypnagogic pop"]);
  expect(tags.broad).toEqual(["Electronic", "Pop"]);
  expect(genresToTags(["Afrobeat"]).broad).toEqual(["Afrobeat"]);
  expect(genresToTags(["Afrobeats"]).broad).toEqual(["Afrobeats & pop"]);
  expect(genresToTags(["Juke", "Synthwave", "Moombahton"]).broad).toEqual(["Electronic"]);
  expect(genresToTags(["Juke", "Synthwave"]).sounds).toEqual(["Juke", "Synthwave"]);
});
