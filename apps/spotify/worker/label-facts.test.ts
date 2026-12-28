import { expect, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import {
  CatalogUnavailable,
  MetadataCatalog,
  metadataCatalogLayer,
} from "../../../packages/spotify-api/catalog-client";
import {
  dueLabels,
  enrichLabelFacts,
  factsKey,
  labelFacts,
  matchLabel,
  readFacts,
} from "./label-facts";
import { WikidataLabels, wikidataFacts, wikidataQuery } from "./label-wikidata";
import { Schema } from "effect";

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
      { type: "logo", url: { resource: "https://example.org/logo.png" } },
      {
        type: "logo",
        url: { resource: "https://commons.wikimedia.org/wiki/File:Ilian_Tape_(logo).svg" },
      },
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
    image:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6e/Ilian_Tape_(logo).svg/330px-Ilian_Tape_(logo).svg.png",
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

const candidate = { name: "Ilian Tape", artists: ["Skee Mask"] };
const binding = {
  label: { value: "http://www.wikidata.org/entity/Q123" },
  matchedName: { value: "Ilian Tape" },
  labelLabel: { value: "Ilian Tape" },
  artistName: { value: "Skee Mask" },
  countryLabel: { value: "Germany" },
  begin: { value: "2007-01-01T00:00:00Z" },
  website: { value: "https://iliantape.com/" },
};
const wikidata = (bindings: ReadonlyArray<typeof binding> = [binding]) => ({
  results: { bindings },
});
function fixture() {
  const entries = new Map<string, string>();
  const store = {
    get: async (key: string) => entries.get(key) ?? null,
    put: async (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  return { store, entries };
}
const unavailable = (until: number) =>
  new CatalogUnavailable({
    scope: "musicbrainz",
    reason: "cooldown",
    status: null,
    until,
  });
const testLayer = (get: (url: string) => Effect.Effect<unknown, CatalogUnavailable>) =>
  Layer.succeed(
    MetadataCatalog,
    MetadataCatalog.of({
      get,
      limit: () => Effect.succeed({ until: 0, next: 0, failures: 0 }),
    }),
  );

it("requires one exact Wikidata label and an associated known artist", () => {
  const decode = Schema.decodeUnknownSync(WikidataLabels);
  expect(wikidataFacts(decode(wikidata()), candidate)).toMatchObject({
    name: "Ilian Tape",
    area: "Germany",
    begin: "2007-01-01",
    source: "https://www.wikidata.org/entity/Q123",
    image: null,
  });
  expect(
    wikidataFacts(
      decode(
        wikidata([
          binding,
          {
            ...binding,
            logo: { value: "http://commons.wikimedia.org/wiki/Special:FilePath/Ilian%20Tape.svg" },
          },
        ]),
      ),
      candidate,
    )?.image,
  ).toBe(
    "https://upload.wikimedia.org/wikipedia/commons/thumb/f/f7/Ilian_Tape.svg/330px-Ilian_Tape.svg.png",
  );
  expect(
    wikidataFacts(
      decode(
        wikidata([
          binding,
          { ...binding, label: { value: "http://www.wikidata.org/entity/Q456" } },
        ]),
      ),
      candidate,
    ),
  ).toBeNull();
  expect(
    wikidataFacts(
      decode(wikidata([{ ...binding, matchedName: { value: "Namesake" } }])),
      candidate,
    ),
  ).toBeNull();
  expect(
    wikidataFacts(
      decode(wikidata([{ ...binding, artistName: { value: "Another Artist" } }])),
      candidate,
    ),
  ).toBeNull();
  expect(
    wikidataFacts(
      decode(wikidata([{ ...binding, website: { value: "javascript:alert(1)" } }])),
      candidate,
    )?.links,
  ).toEqual([]);
  const query = new URL(
    wikidataQuery({ name: 'Label" } UNION {', artists: ["Artist"] }),
  ).searchParams.get("query");
  expect(query).toContain(String.raw`"Label\" } UNION {"@en`);
  expect(query).toContain("GROUP BY ?label LIMIT 2");
});

it("takes the longest-waiting retry first", () => {
  const candidates = ["Newer", "Older"].map((name) => ({ name, artists: ["A"] }));
  const due = dueLabels(
    candidates,
    { labels: {}, checked: {}, retry: { newer: 2000, older: 1000 } },
    5000,
  );
  expect(due.map((row) => row.name)).toEqual(["Older", "Newer"]);
});

it.effect("falls back on MusicBrainz throttling and saves attributed Wikidata facts", () => {
  const f = fixture();
  const requests: Array<string> = [];
  const send = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      requests.push(request.url);
      return request.url.includes("musicbrainz")
        ? new Response(null, { status: 503, headers: { "retry-after": "7200" } })
        : Response.json(wikidata());
    },
    { preconnect: fetch.preconnect },
  );
  return Effect.gen(function* () {
    yield* enrichLabelFacts(f.store, [candidate], 10_000);
    const saved = yield* Effect.promise(() => readFacts(f.store));
    expect(saved.labels["ilian tape"]?.source).toBe("https://www.wikidata.org/entity/Q123");
    expect(saved.checked["ilian tape"]).toBe(10_000);
    expect(requests).toHaveLength(2);
    expect(f.entries.has("catalog:limits:v1:musicbrainz")).toBe(true);
  }).pipe(Effect.provide(metadataCatalogLayer(f.store, send, () => 10_000)));
});

it.effect("uses MusicBrainz facts without making a Wikidata request", () => {
  const f = fixture();
  const requests: Array<string> = [];
  return Effect.gen(function* () {
    yield* enrichLabelFacts(f.store, [candidate], 10_000);
    const saved = yield* Effect.promise(() => readFacts(f.store));
    expect(saved.labels["ilian tape"]?.source).toBe(`https://musicbrainz.org/label/${mbid}`);
    expect(requests.every((url) => url.startsWith("https://musicbrainz.org/"))).toBe(true);
    expect(requests).toHaveLength(2);
  }).pipe(
    Effect.provide(
      testLayer((url) => {
        requests.push(url);
        return Effect.succeed(
          url.includes("/ws/2/label/")
            ? { id: mbid, name: candidate.name }
            : { releases: [release(mbid, candidate.name)] },
        );
      }),
    ),
  );
});

it.effect("defers incomplete misses, preserves old facts and allows later labels through", () => {
  const f = fixture();
  const old = labelFacts({ id: mbid, name: candidate.name });
  f.entries.set(factsKey, JSON.stringify({ labels: { "ilian tape": old }, checked: {} }));
  const candidates = [
    candidate,
    { name: "Warp", artists: ["A"] },
    { name: "Third", artists: ["B"] },
  ];
  return Effect.gen(function* () {
    yield* enrichLabelFacts(f.store, candidates, 10_000, 2);
    const saved = yield* Effect.promise(() => readFacts(f.store));
    expect(saved.labels["ilian tape"]).toEqual(old);
    expect(saved.checked["ilian tape"]).toBeUndefined();
    expect(saved.retry?.["ilian tape"]).toBe(7_210_000);
    expect(dueLabels(candidates, saved, 310_000).map((row) => row.name)).toEqual(["Third"]);
    expect(dueLabels(candidates, saved, 7_210_000).map((row) => row.name)).toEqual([
      "Ilian Tape",
      "Third",
      "Warp",
    ]);
  }).pipe(
    Effect.provide(
      testLayer((url) =>
        url.includes("musicbrainz")
          ? Effect.fail(unavailable(7_210_000))
          : Effect.succeed(wikidata([])),
      ),
    ),
  );
});

it.effect("does not cache malformed provider data as a long-lived no-match", () => {
  const f = fixture();
  return Effect.gen(function* () {
    yield* enrichLabelFacts(f.store, [candidate], 10_000);
    const saved = yield* Effect.promise(() => readFacts(f.store));
    expect(saved.checked["ilian tape"]).toBeUndefined();
    expect(saved.retry?.["ilian tape"]).toBe(1_810_000);
  }).pipe(Effect.provide(testLayer(() => Effect.succeed({ malformed: true }))));
});

it.effect("negative-caches a completed miss only after both providers respond", () => {
  const f = fixture();
  return Effect.gen(function* () {
    yield* enrichLabelFacts(f.store, [candidate], 10_000);
    const saved = yield* Effect.promise(() => readFacts(f.store));
    expect(saved.checked["ilian tape"]).toBe(10_000);
    expect(dueLabels([candidate], saved, 310_000)).toEqual([]);
  }).pipe(
    Effect.provide(
      testLayer((url) =>
        Effect.succeed(url.includes("musicbrainz") ? { releases: [] } : wikidata([])),
      ),
    ),
  );
});

it.effect(
  "rechecks facts saved before label logos once, leaving Bandcamp-sourced facts alone",
  () => {
    const f = fixture();
    const old = labelFacts({ id: mbid, name: candidate.name });
    const { image: _, ...beforeImages } = old ?? { image: null };
    const bandcamp = {
      ...beforeImages,
      name: "Warp",
      source: "https://warprecords.bandcamp.com/",
    };
    const candidates = [candidate, { name: "Warp", artists: ["A"] }];
    f.entries.set(
      factsKey,
      JSON.stringify({
        labels: { "ilian tape": beforeImages, warp: bandcamp },
        checked: { "ilian tape": 9000, warp: 9000 },
      }),
    );
    return Effect.gen(function* () {
      const before = yield* Effect.promise(() => readFacts(f.store));
      expect(dueLabels(candidates, before, 10_000).map((row) => row.name)).toEqual(["Ilian Tape"]);
      yield* enrichLabelFacts(f.store, candidates, 10_000);
      const saved = yield* Effect.promise(() => readFacts(f.store));
      expect(saved.labels["ilian tape"]).toEqual({ ...beforeImages, image: null });
      expect(saved.labels.warp).toEqual(bandcamp);
      expect(dueLabels(candidates, saved, 11_000)).toEqual([]);
    }).pipe(
      Effect.provide(
        testLayer((url) =>
          Effect.succeed(url.includes("musicbrainz") ? { releases: [] } : wikidata([])),
        ),
      ),
    );
  },
);
