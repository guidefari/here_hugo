import { artworkUrl } from "@planetaryescape/opensound/apple-effect";
import type { LibraryResource, LibraryKind } from "@planetaryescape/opensound/apple-effect";
import { Schema } from "effect";
import { LibraryItem, savedPageSize } from "../../../packages/spotify-api/saved-library";
import type { SavedCursor, SavedFilter } from "../../../packages/spotify-api/saved-library";
import { hiddenListeningTrack } from "../../../packages/spotify-api/listening";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import type { Store } from "./poll";

export const kinds = {
  track: "songs",
  album: "albums",
  artist: "artists",
  playlist: "playlists",
} satisfies Record<string, LibraryKind>;
export type Kind = keyof typeof kinds;
export const snapshotKey = (kind: Kind) => `apple:library:v1:${kind}`;
const Entry = Schema.Struct({
  ...LibraryItem.fields,
  url: Schema.NullOr(
    Schema.String.check(
      Schema.isPattern(
        /^https:\/\/music\.apple\.com\/[a-z]{2}\/(?:(?:song|album|artist)\/[1-9]\d*|playlist\/pl\.[\w-]+)$/,
      ),
    ),
  ),
  image: Schema.NullOr(Schema.String),
  isrc: Schema.NullOr(Schema.String),
  durationMs: Schema.NullOr(Schema.Int),
});
export const Row = Schema.Struct({ id: Schema.NonEmptyString, entry: Schema.NullOr(Entry) });
export const Snapshot = Schema.Struct({ checked: Schema.Int, items: Schema.Array(Entry) });
const decode = Schema.decodeUnknownSync(Schema.fromJsonString(Snapshot));

export function project(kind: Kind, region: string, row: LibraryResource): typeof Row.Type {
  const relations = row.relationships?.catalog?.data;
  const catalog =
    relations?.length === 1 && relations[0]?.type === kinds[kind] ? relations[0] : undefined;
  const a = row.attributes;
  if (!a) {
    throw new Error("Missing Apple library attributes");
  }
  if (
    kind === "playlist" &&
    (a.isPublic !== true || !catalog?.attributes || !/^pl\.[\w-]+$/.test(catalog.id))
  ) {
    return { id: row.id, entry: null };
  }
  const path = kind === "track" ? "song" : kind;
  const id = catalog?.id;
  const valid = id && (kind === "playlist" ? /^pl\.[\w-]+$/ : /^[1-9]\d*$/).test(id);
  const url = valid ? `https://music.apple.com/${region}/${path}/${id}` : null;
  const attributes = catalog?.attributes;
  const title = kind === "playlist" ? attributes?.name : a.name;
  if (!title) {
    throw new Error("Missing Apple library title");
  }
  return {
    id: row.id,
    entry: Entry.make({
      title,
      artist: kind === "artist" ? title : (a.artistName ?? ""),
      album: kind === "album" ? title : (a.albumName ?? ""),
      url,
      savedAt: null,
      image: url ? artworkUrl(attributes?.artwork?.url ?? "", 240) : null,
      isrc: attributes?.isrc ?? null,
      durationMs: attributes?.durationInMillis ?? a.durationInMillis ?? null,
    }),
  };
}

export async function liveApple(
  store: Store,
  filter: typeof SavedFilter.Type,
  cursor: typeof SavedCursor.Type | null,
  hidden: typeof ListeningVisibility.Type,
  now = Date.now(),
) {
  const raw = await store.get(snapshotKey(filter.kind));
  if (!raw) {
    return filter.kind === "playlist" ? { items: [], artwork: {}, nextCursor: null } : null;
  }
  const snapshot = decode(raw);
  if (filter.kind === "playlist" && now - snapshot.checked > 3_600_000) {
    return { items: [], artwork: {}, nextCursor: null };
  }
  const offset = cursor && "offset" in cursor.after ? cursor.after.offset : 0;
  const q = filter.q.toLowerCase();
  const artwork: Record<string, string> = {};
  const items: Array<typeof LibraryItem.Type> = [];
  let index = 0;
  for (const item of snapshot.items) {
    const { artist, album, title, url, savedAt, image } = item;
    const song = url?.match(/\/song\/(\d+)$/)?.[1];
    if (
      hiddenListeningTrack(item, hidden) ||
      (url && hidden.tracks.includes(url)) ||
      (song &&
        (hidden.tracks.includes(`apple:song:${song}`) ||
          hidden.tracks.includes(`https://music.apple.com/song/${song}`))) ||
      (q && ![artist, album, title].some((text) => text.toLowerCase().includes(q)))
    ) {
      continue;
    }
    if (index++ < offset) {
      continue;
    }
    if (items.length === savedPageSize) {
      return {
        items,
        artwork,
        nextCursor: JSON.stringify({ ...filter, after: { offset: index - 1 } }),
      };
    }
    items.push({ artist, album, title, url, savedAt });
    if (url && image && artworkUrl(image, 240)) {
      artwork[url] = image;
    }
  }
  return { items, artwork, nextCursor: null };
}
