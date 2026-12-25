import { Option, Schema } from "effect";
import { Catalogue } from "../../apps/spotify/src/playlists";
import type { Playlist } from "../../apps/spotify/src/playlists";
import { applyEnrichment } from "./apply-enrichment";
import { Enrichment } from "./playlist-enrichment";
import type { Store } from "./token-store";

export const publicCatalogueKey = "catalogue:public";
export const hiddenPlaylistsKey = "catalogue:hidden";
export const enrichmentKey = "catalogue:enrichment";

const day = 86_400_000;
const Total = Schema.optionalKey(Schema.NullOr(Schema.Struct({ total: Schema.Int })));

export const playlistPage = Schema.Struct({
  total: Schema.Int,
  next: Schema.NullOr(Schema.String),
  items: Schema.Array(
    Schema.NullOr(
      Schema.Struct({
        id: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9]{22}$/)),
        name: Schema.String,
        description: Schema.NullOr(Schema.String),
        public: Schema.NullOr(Schema.Boolean),
        owner: Schema.Struct({ id: Schema.String, display_name: Schema.NullOr(Schema.String) }),
        images: Schema.NullOr(Schema.Array(Schema.Struct({ url: Schema.String }))),
        items: Total,
        tracks: Total,
      }),
    ),
  ),
});
export type PlaylistPage = typeof playlistPage.Type;
type Item = NonNullable<PlaylistPage["items"][number]>;

const Hidden = Schema.fromJsonString(Schema.Array(Schema.String));
const decodeCatalogue = Schema.decodeUnknownSync(Schema.fromJsonString(Catalogue));
const decodeEnrichment = Schema.decodeUnknownOption(Schema.fromJsonString(Enrichment));

const clean = (text: string) =>
  text
    .replaceAll(/<[^>]*>/g, " ")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&")
    .replaceAll(/\s+/g, " ")
    .trim();

async function listed(read: (offset: number) => Promise<PlaylistPage>) {
  const found = new Map<string, Item>();
  let offset = 0;
  let total: number | null = null;
  for (;;) {
    const page = await read(offset);
    total ??= page.total;
    if (page.total !== total) {
      throw new Error("Spotify playlists changed during the scan");
    }
    offset += page.items.length;
    for (const item of page.items) {
      if (item) {
        found.set(item.id, item);
      }
    }
    if (!page.next) {
      break;
    }
    if (page.items.length === 0) {
      throw new Error("Incomplete Spotify playlist page");
    }
  }
  if (offset !== total) {
    throw new Error("Incomplete Spotify playlist listing");
  }
  return [...found.values()];
}

function entry(
  item: Item,
  previous: typeof Playlist.Type | undefined,
  accountId: string,
): typeof Playlist.Type {
  return {
    ...previous,
    id: item.id,
    title: clean(item.name),
    description:
      item.description === null
        ? (previous?.description ?? "")
        : clean(item.description).slice(0, 600),
    owner: item.owner.display_name ?? item.owner.id,
    own: item.owner.id === accountId,
    artwork: item.images?.[0]?.url ?? null,
    tracks: item.items?.total ?? item.tracks?.total ?? previous?.tracks ?? 0,
    url: `https://open.spotify.com/playlist/${item.id}`,
  };
}

export async function syncPlaylists(
  store: Store,
  input: { readonly now: number; readonly accountId: string },
  read: (offset: number) => Promise<PlaylistPage>,
): Promise<"published" | "unchanged"> {
  const [rawCatalogue, rawHidden, rawEnrichment] = await Promise.all([
    store.get(publicCatalogueKey),
    store.get(hiddenPlaylistsKey),
    store.get(enrichmentKey),
  ]);
  if (rawCatalogue === null || rawHidden === null) {
    throw new Error("Playlist sync needs a published shelf and its hidden list");
  }
  const stored = decodeCatalogue(rawCatalogue);
  const enrichment = rawEnrichment ? decodeEnrichment(rawEnrichment) : Option.none();
  const published = Option.isSome(enrichment) ? applyEnrichment(stored, enrichment.value) : stored;
  const hidden = new Set(Schema.decodeUnknownSync(Hidden)(rawHidden));
  const previous = new Map(published.playlists.map((playlist) => [playlist.id, playlist]));
  const order = new Map(published.playlists.map((playlist, index) => [playlist.id, index]));
  const items = await listed(read);
  const playlists = items
    .filter((item) => item.public === true && !hidden.has(item.id))
    .map((item) => entry(item, previous.get(item.id), input.accountId))
    .sort((a, b) => (order.get(a.id) ?? -1) - (order.get(b.id) ?? -1));
  if (playlists.length < published.playlists.length * 0.9) {
    throw new Error("Spotify returned far fewer playlists than the published shelf");
  }
  const next = {
    ...published,
    capturedAt: new Date(input.now).toISOString(),
    playlists,
  };
  const unchanged =
    JSON.stringify(playlists) === JSON.stringify(published.playlists) &&
    input.now - Date.parse(stored.capturedAt) < day;
  if (unchanged) {
    return "unchanged";
  }
  await store.put(publicCatalogueKey, JSON.stringify(next));
  return "published";
}
