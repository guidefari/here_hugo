import { Schema } from "effect";
import { LabelFacts, labelKey } from "../shared/labels";
import { catalog } from "./label-catalog";
import type { Store } from "./poll";

export const factsKey = "labels:facts:v1";
const found = 180 * 86_400_000;
const missing = 45 * 86_400_000;
const perRun = 2;
const spacing = 1100;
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
});
type FactsIndex = typeof FactsIndex.Type;
const decodeIndex = Schema.decodeUnknownOption(Schema.fromJsonString(FactsIndex));

export async function readFacts(store: Pick<Store, "get">): Promise<FactsIndex> {
  const raw = await store.get(factsKey);
  const decoded = raw ? decodeIndex(raw) : null;
  return decoded?._tag === "Some" ? decoded.value : { labels: {}, checked: {} };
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
  };
  const valid = Schema.decodeUnknownOption(LabelFacts)(facts);
  return valid._tag === "Some" ? valid.value : null;
}

const quote = (value: string) => `"${value.replaceAll(/["\\]/g, " ").trim()}"`;
const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export type LabelCandidate = { readonly name: string; readonly artists: ReadonlyArray<string> };

export function dueLabels(
  candidates: ReadonlyArray<LabelCandidate>,
  index: FactsIndex,
  now: number,
) {
  return candidates.filter(({ name }) => {
    const key = labelKey(name);
    if (generic.has(key) || /\(pty\)|\bltd\b|\blimited\b|\binc\b/.test(key)) {
      return false;
    }
    const checked = index.checked[key];
    if (checked === undefined) {
      return true;
    }
    return checked <= now - (index.labels[key] ? found : missing);
  });
}

export async function enrichLabels(
  store: Store,
  candidates: ReadonlyArray<LabelCandidate>,
  now: number,
  send: typeof fetch = fetch,
) {
  const index = await readFacts(store);
  const due = dueLabels(candidates, index, now).slice(0, perRun);
  if (!due.length) {
    return;
  }
  const labels = { ...index.labels };
  const checked = { ...index.checked };
  try {
    for (const { name, artists } of due) {
      const key = labelKey(name);
      let id: string | null = null;
      for (const artist of artists.slice(0, 2)) {
        await pause(spacing);
        const query = `label:${quote(name)} AND artist:${quote(artist)}`;
        id = matchLabel(
          await catalog(
            store,
            `https://musicbrainz.org/ws/2/release/?query=${encodeURIComponent(query)}&fmt=json&limit=10`,
            send,
          ),
          name,
        );
        if (id) {
          break;
        }
      }
      if (id) {
        await pause(spacing);
        labels[key] = labelFacts(
          await catalog(
            store,
            `https://musicbrainz.org/ws/2/label/${id}?inc=url-rels&fmt=json`,
            send,
          ),
        );
      } else {
        labels[key] = null;
      }
      checked[key] = now;
    }
  } finally {
    await store.put(factsKey, JSON.stringify({ labels, checked }));
  }
}
