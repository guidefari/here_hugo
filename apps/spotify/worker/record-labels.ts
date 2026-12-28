import { Effect, Schema } from "effect";
import { metadataCatalogLayer } from "../../../packages/spotify-api/catalog-client";
import type { D1Database } from "@cloudflare/workers-types";
import { SavedTrack } from "../../../packages/spotify-api/saved-library";
import { snapshotKey } from "./apple-snapshot";
import { appleEdition, spotifyEdition, visible } from "./recording-directory";
import type { Edition } from "./recording-directory";
import { listeningVisibility } from "./listening-visibility";
import type { Store } from "./poll";
import {
  factsSummary,
  LabelDirectory,
  LabelImages,
  labelImagesKey,
  labelKey,
  LabelLibrary,
} from "../shared/labels";
import type { LabelImage } from "../shared/labels";
import { coversOf, labelIndex, rosterOf } from "../src/label-index";
import { commaNamesIn, optionalArtistCredits } from "./library-artists";
import { readFacts } from "./label-facts";
import { readLabelPlays } from "./label-plays";
import { reminderArtwork } from "../shared/reminder-artwork";
import { bandcampLabels } from "./bandcamp-labels";
import { enrichmentStatus } from "./label-enrichment";
import { memoizeByRaw } from "./hot-cache";
import { parseAppleSnapshot } from "./parsed-cache";

export const indexKey = "labels:v1";
const Credit = Schema.Struct({
  label: Schema.NullOr(Schema.NonEmptyString),
  barcode: Schema.NullOr(Schema.String),
  image: Schema.NullOr(Schema.String),
  checked: Schema.Int,
});
export type Credit = typeof Credit.Type;
const Index = Schema.Struct({
  releases: Schema.Record(Schema.String, Credit),
  links: Schema.Record(Schema.String, Schema.String),
  fallback: Schema.Record(Schema.String, Schema.NullOr(Schema.String)),
  next: Schema.Int,
  turn: Schema.Int,
});
const decode = memoizeByRaw(Schema.decodeUnknownSync(Schema.fromJsonString(Index)));
const decodeImages = memoizeByRaw(Schema.decodeUnknownOption(Schema.fromJsonString(LabelImages)));
export async function readIndex(store: Store) {
  const raw = await store.get(indexKey);
  return raw
    ? decode(raw)
    : Index.make({ releases: {}, links: {}, fallback: {}, next: 0, turn: 0 });
}
type State = typeof Index.Type;
function credit(state: State, release: string) {
  const row = state.releases[release];
  return row?.label ?? (row?.barcode ? state.fallback[row.barcode] : null);
}
export async function releaseMetadata(store: Store, editions: ReadonlyArray<Edition>) {
  const index = await Effect.runPromise(Effect.option(Effect.tryPromise(() => readIndex(store))));
  return editions.map(({ url }) => {
    if (index._tag === "None") {
      return null;
    }
    const release = index.value.links[url] ?? "";
    return {
      label: credit(index.value, release),
      image: reminderArtwork(index.value.releases[release]?.image ?? null),
    };
  });
}
const likes = memoizeByRaw(
  Schema.decodeUnknownSync(
    Schema.fromJsonString(
      Schema.Struct({
        tracks: Schema.Array(
          Schema.Struct({
            ...SavedTrack.fields,
            albumId: Schema.optionalKey(Schema.NullOr(SavedTrack.fields.trackId)),
          }),
        ),
      }),
    ),
  ),
);
export const spotifyAlbum = (id: string) => `https://open.spotify.com/album/${id}`;
export async function library(store: Store) {
  const [songs, albums, saved, hidden] = await Promise.all([
    store.get(snapshotKey("track")),
    store.get(snapshotKey("album")),
    store.get("spotify:likes:v1"),
    Effect.runPromise(listeningVisibility(store)),
  ]);
  const entries = new Map<string, Edition>();
  const links = new Map<string, string>();
  for (const song of saved ? likes(saved).tracks : []) {
    const entry = spotifyEdition(song.trackId, song);
    if (visible(entry, hidden)) {
      entries.set(entry.url, entry);
      if (song.albumId) {
        links.set(entry.url, spotifyAlbum(song.albumId));
      }
    }
  }
  for (const song of songs ? parseAppleSnapshot("track", songs).items : []) {
    const entry = appleEdition(song);
    if (entry && visible(entry, hidden)) {
      entries.set(entry.url, entry);
    }
  }
  for (const album of albums ? parseAppleSnapshot("album", albums).items : []) {
    const { url, title, artist, image } = album;
    if (!url?.includes("/album/")) {
      continue;
    }
    const entry = { id: url, title, artist, image, album: title, url };
    if (visible(entry, hidden)) {
      entries.set(url, entry);
      links.set(url, url);
    }
  }
  return { entries, links, pending: !songs || !albums || !saved };
}
export async function labelItems(store: Store, db?: D1Database) {
  const [state, { entries, links, pending }, bandcamp] = await Promise.all([
    readIndex(store),
    library(store),
    bandcampLabels(store, db),
  ]);
  const items = [...bandcamp];
  let indexing = pending;
  for (const { title, artist, album, url, image } of entries.values()) {
    const release = links.get(url) ?? state.links[url];
    if (release === undefined || !state.releases[release]) {
      indexing ||= release !== "";
      continue;
    }
    const row = state.releases[release];
    const label = credit(state, release);
    if (label) {
      items.push({
        title,
        artist,
        album,
        url,
        release,
        label,
        image: reminderArtwork(image ?? row.image),
      });
    } else {
      indexing ||= !!row.barcode && state.fallback[row.barcode] === undefined;
    }
  }
  return { items, indexing };
}

export function labelCandidates(
  items: ReadonlyArray<{
    readonly label: string;
    readonly artist: string;
    readonly release: string;
  }>,
) {
  const labels = new Map<
    string,
    { name: string; releases: Set<string>; artists: Map<string, number> }
  >();
  for (const item of items) {
    const key = labelKey(item.label);
    const row = labels.get(key) ?? { name: item.label, releases: new Set(), artists: new Map() };
    row.releases.add(item.release);
    if (item.artist) {
      row.artists.set(item.artist, (row.artists.get(item.artist) ?? 0) + 1);
    }
    labels.set(key, row);
  }
  return [...labels.values()]
    .sort((a, b) => b.releases.size - a.releases.size)
    .map(({ name, artists }) => ({
      name,
      artists: [...artists].sort((a, b) => b[1] - a[1]).map(([artist]) => artist),
    }));
}

export async function labelLibrary(
  request: Request,
  store: Store,
  db?: D1Database,
  now = Date.now(),
) {
  const headers = { "Cache-Control": "no-store" };
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  }
  try {
    const params = new URL(request.url).searchParams;
    const view = params.get("view");
    const filterLabel = params.get("label");
    const targetKey = filterLabel ? labelKey(filterLabel) : null;
    const [{ items: allItems, indexing }, facts, plays, credits, imageData] = await Promise.all([
      labelItems(store, db),
      readFacts(store).catch(() => null),
      readLabelPlays(store).catch(() => null),
      view === "directory"
        ? Effect.runPromise(optionalArtistCredits(store))
        : Promise.resolve(null),
      store.get(labelImagesKey).catch(() => null),
    ]);
    const parsedImages = imageData ? decodeImages(imageData) : null;
    const images: Record<string, LabelImage> = Object.fromEntries(
      Object.entries(facts?.labels ?? {}).flatMap(([key, value]) =>
        value?.image ? [[key, { url: value.image, source: value.source }]] : [],
      ),
    );
    if (parsedImages?._tag === "Some") {
      Object.assign(images, parsedImages.value);
    }
    if (view === "directory") {
      const commaNames = commaNamesIn(credits, () => false);
      const grouped = labelIndex(LabelLibrary.make({ items: allItems, indexing }));
      const enrichment = facts
        ? await enrichmentStatus(allItems, facts, now).pipe(
            Effect.provide(metadataCatalogLayer(store)),
            Effect.runPromise,
          )
        : null;
      const labels = [...grouped.entries()].map(([key, label]) => {
        const heard = plays?.labels?.[key]?.plays;
        const sourced = facts?.labels[key];
        const entry = {
          ...(sourced && { about: factsSummary(sourced) }),
          ...(images[key] && { image: images[key] }),
          key,
          name: label.name,
          releases: label.releases.size,
          covers: coversOf(label, 4),
          roster: rosterOf(label, 2, commaNames),
        };
        return heard && heard > 0 ? { ...entry, plays: heard } : entry;
      });
      return Response.json(LabelDirectory.make({ indexing, enrichment, labels }), { headers });
    }
    const items = targetKey
      ? allItems.filter((item) => labelKey(item.label) === targetKey)
      : allItems;
    const known = Object.fromEntries(
      Object.entries(facts?.labels ?? {}).flatMap(([key, value]) =>
        value && (!targetKey || key === targetKey) ? [[key, value]] : [],
      ),
    );
    const filteredPlays =
      targetKey && plays?.labels
        ? plays.labels[targetKey]
          ? { [targetKey]: plays.labels[targetKey] }
          : {}
        : plays?.labels;
    const body: typeof LabelLibrary.Type = LabelLibrary.make({ items, indexing });
    const enrichment =
      facts && !targetKey
        ? await enrichmentStatus(allItems, facts, now).pipe(
            Effect.provide(metadataCatalogLayer(store)),
            Effect.runPromise,
          )
        : null;
    const enriched = {
      ...body,
      facts: Object.keys(known).length ? known : undefined,
      images: Object.fromEntries(
        [...new Set(items.map((item) => labelKey(item.label)))].flatMap((key) =>
          images[key] ? [[key, images[key]]] : [],
        ),
      ),
      plays: filteredPlays,
      enrichment,
    };
    return Response.json(enriched, { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
