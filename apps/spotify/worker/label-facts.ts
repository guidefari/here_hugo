import { Effect, Schema } from "effect";
import { LabelFacts, labelKey } from "../shared/labels";
import { commonsThumbnail } from "../shared/commons-image";
import {
  CatalogUnavailable,
  MetadataCatalog,
  metadataCatalogLayer,
} from "../../../packages/spotify-api/catalog-client";
import { WikidataLabels, wikidataFacts, wikidataQuery } from "./label-wikidata";
import type { Store } from "./poll";

export const factsKey = "labels:facts:v1";
const found = 180 * 86_400_000;
const missing = 45 * 86_400_000;
const perRun = 10;
const generic = new Set([
  "independent",
  "self-released",
  "self released",
  "[no label]",
  "not on label",
]);

const FactsIndex = Schema.Struct({
  labels: Schema.Record(Schema.String, Schema.NullOr(LabelFacts)),
  checked: Schema.Record(Schema.String, Schema.Int),
  retry: Schema.optionalKey(Schema.Record(Schema.String, Schema.Int)),
});
export type FactsIndex = typeof FactsIndex.Type;
export class FactsUnavailable extends Schema.TaggedError<FactsUnavailable>()("FactsUnavailable", {
  reason: Schema.Literals(["storage", "decode"]),
}) {}
export const readFactsEffect = Effect.fn("Labels.readFacts")(function* (store: Pick<Store, "get">) {
  const raw = yield* Effect.tryPromise({
    try: () => store.get(factsKey),
    catch: () => new FactsUnavailable({ reason: "storage" }),
  });
  if (raw === null) {
    return { labels: {}, checked: {} } satisfies FactsIndex;
  }
  return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(FactsIndex))(raw).pipe(
    Effect.mapError(() => new FactsUnavailable({ reason: "decode" })),
  );
});

export function readFacts(store: Pick<Store, "get">): Promise<FactsIndex> {
  return Effect.runPromise(readFactsEffect(store));
}

const ReleaseSearch = Schema.Struct({
  releases: Schema.Array(
    Schema.Struct({
      "label-info": Schema.optionalKey(
        Schema.Array(
          Schema.Struct({
            label: Schema.optionalKey(
              Schema.NullOr(Schema.Struct({ id: Schema.String, name: Schema.String })),
            ),
          }),
        ),
      ),
    }),
  ),
});
const decodeReleases = Schema.decodeUnknownOption(ReleaseSearch);

export function matchLabel(raw: unknown, name: string) {
  const decoded = decodeReleases(raw);
  if (decoded._tag === "None") {
    return null;
  }
  const ids = new Set<string>();
  for (const release of decoded.value.releases) {
    for (const info of release["label-info"] ?? []) {
      if (info.label && labelKey(info.label.name) === labelKey(name)) {
        ids.add(info.label.id);
      }
    }
  }
  const [id] = ids;
  return ids.size === 1 && id && /^[0-9a-f-]{36}$/.test(id) ? id : null;
}

const LabelLookup = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  type: Schema.optionalKey(Schema.NullOr(Schema.String)),
  area: Schema.optionalKey(Schema.NullOr(Schema.Struct({ name: Schema.String }))),
  "life-span": Schema.optionalKey(
    Schema.Struct({
      begin: Schema.optionalKey(Schema.NullOr(Schema.String)),
      end: Schema.optionalKey(Schema.NullOr(Schema.String)),
    }),
  ),
  relations: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        type: Schema.String,
        url: Schema.optionalKey(Schema.Struct({ resource: Schema.String })),
      }),
    ),
  ),
});
const decodeLookup = Schema.decodeUnknownOption(LabelLookup);
const kinds = {
  "official homepage": "Website",
  bandcamp: "Bandcamp",
  discogs: "Discogs",
  wikidata: "Wikidata",
  wikipedia: "Wikipedia",
  soundcloud: "SoundCloud",
} satisfies Record<string, string>;
const kindOf = (type: string) => Object.entries(kinds).find(([relation]) => relation === type)?.[1];

export function labelFacts(raw: unknown): LabelFacts | null {
  const decoded = decodeLookup(raw);
  if (decoded._tag === "None") {
    return null;
  }
  const label = decoded.value;
  const links = (label.relations ?? []).flatMap((relation) => {
    const kind = kindOf(relation.type);
    const url = relation.url?.resource;
    return kind && url?.startsWith("https://") && !/\s/.test(url) ? [{ kind, url }] : [];
  });
  const facts = {
    name: label.name,
    type: label.type ?? null,
    area: label.area?.name ?? null,
    begin: label["life-span"]?.begin ?? null,
    end: label["life-span"]?.end ?? null,
    links: links.filter((link, index) => links.findIndex((l) => l.url === link.url) === index),
    source: `https://musicbrainz.org/label/${label.id}`,
    image:
      (label.relations ?? [])
        .map((relation) =>
          relation.type === "logo" && relation.url ? commonsThumbnail(relation.url.resource) : null,
        )
        .find(Boolean) ?? null,
  };
  const valid = Schema.decodeUnknownOption(LabelFacts)(facts);
  return valid._tag === "Some" ? valid.value : null;
}

const quote = (value: string) => `"${value.replaceAll(/["\\]/g, " ").trim()}"`;

export type LabelCandidate = { readonly name: string; readonly artists: ReadonlyArray<string> };

export function canEnrichLabel(name: string) {
  const key = labelKey(name);
  return !generic.has(key) && !/\(pty\)|\bltd\b|\blimited\b|\binc\b/.test(key);
}

const unlookedImage = (facts: LabelFacts) =>
  facts.image === undefined && !facts.source.endsWith(".bandcamp.com/");

export function dueLabels(
  candidates: ReadonlyArray<LabelCandidate>,
  index: FactsIndex,
  now: number,
) {
  const due = candidates.filter(({ name }) => {
    const key = labelKey(name);
    if ((index.retry?.[key] ?? 0) > now) {
      return false;
    }
    if (!canEnrichLabel(name)) {
      return false;
    }
    const checked = index.checked[key];
    const facts = index.labels[key];
    if (checked === undefined || (facts && unlookedImage(facts))) {
      return true;
    }
    return checked <= now - (facts ? found : missing);
  });
  const deferred = ({ name }: LabelCandidate) => Boolean(index.retry?.[labelKey(name)]);
  const fresh = due.filter((candidate) => !deferred(candidate));
  const retryAt = ({ name }: LabelCandidate) => index.retry?.[labelKey(name)] ?? 0;
  const retries = due.filter(deferred).sort((a, b) => retryAt(a) - retryAt(b));
  return Array.from({ length: Math.max(fresh.length, retries.length) }, (_, i) => [
    retries[i],
    fresh[i],
  ])
    .flat()
    .filter((candidate) => candidate !== undefined);
}

export const enrichLabelFacts = Effect.fn("Labels.enrichFacts")(function* (
  store: Store,
  candidates: ReadonlyArray<LabelCandidate>,
  now: number,
  limit: number = perRun,
) {
  const client = yield* MetadataCatalog;
  const index = yield* readFactsEffect(store);
  const due = dueLabels(candidates, index, now).slice(0, limit);
  if (!due.length) {
    return;
  }
  const labels = { ...index.labels };
  const checked = { ...index.checked };
  const retry = { ...index.retry };
  const readMusicBrainz = Effect.fn("Labels.musicBrainz")(function* ({
    name,
    artists,
  }: LabelCandidate) {
    let id: string | null = null;
    for (const artist of artists.slice(0, 2)) {
      const query = `label:${quote(name)} AND artist:${quote(artist)}`;
      const releases = yield* client
        .get(
          `https://musicbrainz.org/ws/2/release/?query=${encodeURIComponent(query)}&fmt=json&limit=10`,
        )
        .pipe(Effect.flatMap(Schema.decodeUnknownEffect(ReleaseSearch)));
      id = matchLabel(releases, name);
      if (id) {
        break;
      }
    }
    if (!id) {
      return null;
    }
    const raw = yield* client
      .get(`https://musicbrainz.org/ws/2/label/${id}?inc=url-rels&fmt=json`)
      .pipe(Effect.flatMap(Schema.decodeUnknownEffect(LabelLookup)));
    if (raw.id !== id || labelKey(raw.name) !== labelKey(name)) {
      return null;
    }
    return labelFacts(raw);
  });
  const readWikidata = Effect.fn("Labels.wikidata")(function* (candidate: LabelCandidate) {
    const raw = yield* client
      .get(wikidataQuery(candidate))
      .pipe(Effect.flatMap(Schema.decodeUnknownEffect(WikidataLabels)));
    return wikidataFacts(raw, candidate);
  });
  const resultOf = Effect.fn("Labels.providerOutcome")(function* <E>(
    operation: Effect.Effect<LabelFacts | null, E>,
  ) {
    return yield* operation.pipe(
      Effect.match({
        onSuccess: (facts) => ({ facts, retry: 0 }),
        onFailure: (failure) => ({
          facts: null,
          retry: Schema.is(CatalogUnavailable)(failure)
            ? (failure.until ?? now + 1_800_000)
            : now + 1_800_000,
        }),
      }),
    );
  });
  const cooling = Effect.forEach(
    ["https://musicbrainz.org/ws/2/release/", "https://query.wikidata.org/sparql"],
    (url) => client.limit(url),
  ).pipe(Effect.map((limits) => limits.every(({ until }) => until > now)));
  for (const candidate of due) {
    if (yield* cooling) {
      break;
    }
    const key = labelKey(candidate.name);
    const primary = yield* resultOf(readMusicBrainz(candidate));
    const fallback = primary.facts ? primary : yield* resultOf(readWikidata(candidate));
    const facts = primary.facts ?? fallback.facts;
    const deadline = Math.max(primary.retry, fallback.retry);
    if (!facts && deadline > 0) {
      retry[key] = deadline;
      continue;
    }
    const previous = labels[key];
    if (facts) {
      labels[key] = { ...facts, image: facts.image ?? previous?.image ?? null };
    } else if (previous && unlookedImage(previous)) {
      labels[key] = { ...previous, image: null };
    }
    checked[key] = now;
    retry[key] = 0;
  }
  yield* Effect.tryPromise(() => store.put(factsKey, JSON.stringify({ labels, checked, retry })));
});

export function enrichLabels(
  store: Store,
  candidates: ReadonlyArray<LabelCandidate>,
  now: number,
  send: typeof fetch = fetch,
) {
  return enrichLabelFacts(store, candidates, now).pipe(
    Effect.provide(metadataCatalogLayer(store, send)),
    Effect.runPromise,
  );
}
