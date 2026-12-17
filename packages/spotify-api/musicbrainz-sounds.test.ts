import { expect, it } from "vitest";
import { musicBrainzSounds } from "./musicbrainz-sounds";

it("retains supported niche sound tags without treating instruments or occupations as genres", () => {
  const sounds = musicBrainzSounds(
    {
      id: "example",
      genres: [{ name: "contemporary jazz", count: 1 }],
      tags: [
        { name: "drummer", count: 100 },
        { name: "microfunk", count: 1 },
        { name: "contemporary jazz", count: 1 },
      ],
    },
    "artist",
  );
  expect(sounds.map((s) => s.id).sort()).toEqual(["contemporary-jazz", "microfunk"]);
  expect(
    sounds.every(
      (s) => s.support === 1 && s.scope === "contains" && s.basis === "artist-associated",
    ),
  ).toBe(true);
});
it("keeps recording and release evidence scoped to their actual subjects", () => {
  const entity = {
    id: "example",
    genres: [
      { name: "ambient", count: 10 },
      { name: "techno", count: 1 },
    ],
  };
  expect(musicBrainzSounds(entity, "recording")).toEqual([
    {
      id: "ambient",
      label: "Ambient",
      support: 1,
      scope: "contains",
      basis: "recording-associated",
      sources: ["https://musicbrainz.org/recording/example"],
    },
  ]);
  expect(musicBrainzSounds(entity, "release-group")[0]?.basis).toBe("release-group");
});
