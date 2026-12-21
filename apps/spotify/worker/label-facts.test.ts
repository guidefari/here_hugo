import { expect, it } from "vitest";
import { dueLabels, labelFacts, matchLabel } from "./label-facts";

const mbid = "0a1b2c3d-1111-2222-3333-444455556666";
const other = "9f8e7d6c-1111-2222-3333-444455556666";

const release = (id: string, name: string) => ({ "label-info": [{ label: { id, name } }] });

it("accepts a label only when one MusicBrainz label with that exact name credits the artist's releases", () => {
  expect(matchLabel({ releases: [release(mbid, "Ilian Tape")] }, "ilian tape")).toBe(mbid);
  expect(matchLabel({ releases: [release(mbid, "Ilian Tapes")] }, "Ilian Tape")).toBeNull();
  expect(
    matchLabel({ releases: [release(mbid, "Warp"), release(other, "Warp")] }, "Warp"),
  ).toBeNull();
  expect(matchLabel({ nonsense: true }, "Warp")).toBeNull();
});

it("keeps sourced facts and only known link kinds over https", () => {
  const facts = labelFacts({
    id: mbid,
    name: "Ilian Tape",
    type: "Original Production",
    area: { name: "Germany" },
    "life-span": { begin: "2007", end: null },
    relations: [
      { type: "official homepage", url: { resource: "https://iliantape.com/" } },
      { type: "bandcamp", url: { resource: "https://iliantape.bandcamp.com/" } },
      { type: "bandcamp", url: { resource: "https://iliantape.bandcamp.com/" } },
      { type: "blog", url: { resource: "https://example.org/" } },
      { type: "discogs", url: { resource: "http://www.discogs.com/label/1" } },
    ],
  });
  expect(facts).toEqual({
    name: "Ilian Tape",
    type: "Original Production",
    area: "Germany",
    begin: "2007",
    end: null,
    links: [
      { kind: "Website", url: "https://iliantape.com/" },
      { kind: "Bandcamp", url: "https://iliantape.bandcamp.com/" },
    ],
    source: `https://musicbrainz.org/label/${mbid}`,
  });
});

it("skips generic and corporate credits and waits before rechecking", () => {
  const now = Date.UTC(2026, 11, 21);
  const candidates = ["Independent", "Universal Music (Pty) Ltd", "Warp", "10k", "Ilian Tape"].map(
    (name) => ({ name, artists: ["A"] }),
  );
  const due = dueLabels(
    candidates,
    {
      labels: { warp: null },
      checked: { warp: now - 86_400_000, "10k": now - 60 * 86_400_000 },
    },
    now,
  );
  expect(due.map((row) => row.name)).toEqual(["10k", "Ilian Tape"]);
});
