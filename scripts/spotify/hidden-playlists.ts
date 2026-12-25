import { Schema } from "effect";
import source from "../../apps/spotify/src/playlist-catalog.json";
import { hiddenPlaylistsKey, publicCatalogueKey } from "../../packages/spotify-api/playlist-sync";

const decodeShelf = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({ playlists: Schema.Array(Schema.Struct({ id: Schema.String })) }),
  ),
);

export function hiddenFrom(published: ReadonlyArray<{ readonly id: string }>) {
  const shown = new Set(published.map(({ id }) => id));
  return source.playlists.map(({ id }) => id).filter((id) => !shown.has(id));
}

export async function seedHiddenPlaylists(store: {
  get(key: string): Promise<string>;
  put(key: string, value: string): Promise<void>;
}) {
  const existing = await store.get(hiddenPlaylistsKey).catch(() => null);
  if (existing !== null) {
    return;
  }
  const hidden = hiddenFrom(decodeShelf(await store.get(publicCatalogueKey)).playlists);
  await store.put(hiddenPlaylistsKey, JSON.stringify(hidden));
}
