import { expect, it } from "vitest";
import { artFor } from "./listening-art";

it("keeps covers from every service we archive and nothing else", () => {
  const spotify = `https://i.scdn.co/image/${"a".repeat(40)}`;
  const bandcamp = "https://f4.bcbits.com/img/a1089327909_2.jpg";
  const artwork = { spotify, bandcamp, other: "https://tracker.example/a.jpg" };
  expect(artFor(artwork, "spotify")).toBe(spotify);
  expect(artFor(artwork, "bandcamp")).toBe(bandcamp);
  expect(artFor(artwork, "other")).toBeNull();
  expect(artFor(artwork, null)).toBeNull();
});
