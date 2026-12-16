import { Schema } from "effect";
import { expect, it } from "vitest";
import {
  LabelEvidence,
  Override,
  Suggestion,
  TermId,
  expandTerms,
  resolveFacet,
  terms,
} from "./music-taxonomy";

const id = Schema.decodeUnknownSync(TermId);
const suggestion = (
  term: string,
  scope: "playlist" | "contains" = "playlist",
  status: "supported" | "candidate" = "supported",
) =>
  Schema.decodeUnknownSync(Suggestion)({
    term,
    scope,
    status,
    evidence: [
      {
        source: "independent label",
        url: "https://label.example/release-one",
        subject: "release-one",
      },
    ],
  });

it("has unique identifiers, same-facet parents and no cycles", () => {
  const map = new Map(terms.map((t) => [t.id, t]));
  expect(map.size).toBe(terms.length);
  const visit = (key: string, path: ReadonlyArray<string>) => {
    expect(path).not.toContain(key);
    const entry = map.get(key);
    expect(entry).toBeDefined();
    for (const parent of entry?.parents ?? []) {
      expect(map.get(parent)?.facet).toBe(entry?.facet);
      visit(parent, [...path, key]);
    }
  };
  for (const entry of terms) {
    visit(entry.id, []);
  }
});
it("keeps neighbouring sounds and non-musical facets distinct", () => {
  expect(expandTerms([id("microfunk")])).toEqual(
    new Set(["microfunk", "minimal-dnb", "drum-and-bass"]),
  );
  expect(expandTerms([id("dub-techno")])).not.toContain("dub-reggae");
  expect(expandTerms([id("drone")])).not.toContain("ambient");
  expect(expandTerms([id("afrobeat")])).not.toContain("afrobeats");
  expect(expandTerms([id("research-pile")])).not.toContain("deep-work");
  expect(expandTerms([id("zimbabwean-urban-grooves")])).not.toContain("hip-hop");
});
it("allows multiple sounds without promoting one track or an uncertain candidate to a playlist verdict", () => {
  const suggestions = [
    suggestion("microfunk"),
    suggestion("ambient"),
    suggestion("liquid-dnb", "contains"),
    suggestion("techno", "playlist", "candidate"),
  ];
  expect(resolveFacet("sound", suggestions)).toEqual([id("microfunk"), id("ambient")]);
  expect(resolveFacet("mood", suggestions)).toEqual([]);
  expect(
    Schema.decodeUnknownOption(Suggestion)({
      term: "idm",
      scope: "playlist",
      status: "supported",
      evidence: [],
    }),
  ).toMatchObject({ _tag: "None" });
});
it("preserves owner adjustments across fresh suggestions and supports explicit suppression", () => {
  const override = Schema.decodeUnknownSync(Override)({
    _tag: "Adjust",
    facet: "sound",
    add: ["ambient"],
    remove: ["microfunk"],
  });
  expect(resolveFacet("sound", [suggestion("microfunk")], override)).toEqual([id("ambient")]);
  expect(resolveFacet("sound", [suggestion("microfunk"), suggestion("idm")], override)).toEqual([
    id("idm"),
    id("ambient"),
  ]);
  expect(
    resolveFacet(
      "sound",
      [suggestion("idm")],
      Schema.decodeUnknownSync(Override)({ _tag: "Suppress", facet: "sound" }),
    ),
  ).toEqual([]);
  expect(
    Schema.decodeUnknownOption(Override)({ _tag: "Replace", facet: "sound", terms: ["coding"] }),
  ).toMatchObject({ _tag: "None" });
  expect(
    Schema.decodeUnknownOption(Override)({
      _tag: "Adjust",
      facet: "sound",
      add: ["idm"],
      remove: ["idm"],
    }),
  ).toMatchObject({ _tag: "None" });
});
it("keeps release label credits separate from genre assertions", () => {
  const credit = Schema.decodeUnknownSync(LabelEvidence)({
    release: "release-two",
    label: "Example Records",
    role: "reissue-imprint",
    sourceUrl: "https://label.example/reissue",
  });
  expect(credit.role).toBe("reissue-imprint");
  expect(credit).not.toHaveProperty("term");
  expect(Schema.decodeUnknownOption(Suggestion)(credit)).toMatchObject({ _tag: "None" });
});
