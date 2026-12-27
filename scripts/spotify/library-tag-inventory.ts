import { Schema } from "effect";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { cloudRequest, musicBindings } from "./cloud-admin";
import { LibraryItem, LibraryKind, LibraryService } from "../../packages/spotify-api/saved-library";
import { Snapshot as AppleSnapshot } from "../../apps/spotify/worker/apple-snapshot";
import { LikedSnapshot } from "../../packages/spotify-api/liked-metadata";
import { Catalogue, tagName } from "../../apps/spotify/src/playlists";
import { ArtistCreditIndex, artistCreditsKey } from "../../packages/spotify-api/artist-credits";

const Subject = Schema.Struct({
  ...LibraryItem.fields,
  service: LibraryService,
  kind: LibraryKind,
});
const LibraryInventory = Schema.Struct({
  capturedAt: Schema.String,
  items: Schema.Array(Subject),
});
const bindings = await musicBindings();
const namespace = bindings.find((b) => b.name === "CURRENT")?.namespace_id;
const database = bindings.find((b) => b.name === "HISTORY")?.id;
if (!namespace || !database) {
  throw new Error("Library bindings unavailable");
}
const rows = Schema.decodeUnknownSync(
  Schema.Struct({
    result: Schema.Array(Schema.Struct({ results: Schema.Array(Subject) })),
  }),
)(
  await (
    await cloudRequest(`/d1/database/${database}/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sql: "select service, kind, title, artist, album, url, null as savedAt from library_entries where account_id = (select account_id from history_sync where source = 'spotify') and service in ('spotify','apple_music','bandcamp')",
      }),
    })
  ).json(),
).result.flatMap((r) => r.results);
const read = async (key: string) =>
  cloudRequest(`/storage/kv/namespaces/${namespace}/values/${encodeURIComponent(key)}`);
const likes = Schema.decodeUnknownSync(LikedSnapshot)(
  await (await read("spotify:likes:v1")).json(),
);
const credits = Schema.decodeUnknownSync(ArtistCreditIndex)(
  await (await read(artistCreditsKey)).json(),
);
const items: Array<typeof Subject.Type> = rows.filter(
  (r) => !(r.service === "spotify" && r.kind === "track"),
);
const catalogue = Schema.decodeUnknownSync(Catalogue)(
  await (await read("catalogue:public")).json(),
);
const playlistSeeds = catalogue.playlists.map((p) => ({
  key: p.url,
  names: [
    ...(p.sounds ?? []).map((s) => s.label),
    ...(p.genre ? [tagName("genre", p.genre) ?? p.genre] : []),
  ],
}));
items.push(
  ...catalogue.playlists.map((p) => ({
    service: "spotify" as const,
    kind: "playlist" as const,
    title: p.title,
    artist: "",
    album: "",
    url: p.url,
    savedAt: null,
  })),
  ...likes.tracks.map((t) => ({
    service: "spotify" as const,
    kind: "track" as const,
    title: t.title,
    artist: t.artist,
    album: t.album,
    url: `https://open.spotify.com/track/${t.trackId}`,
    savedAt: t.savedAt,
    artistRefs: (credits.tracks[t.trackId] ?? []).map((artist) => ({
      ...artist,
      service: "spotify" as const,
    })),
  })),
);
for (const kind of ["track", "album", "artist", "playlist"]) {
  const selected = Schema.decodeUnknownSync(LibraryKind)(kind);
  const response = await read(`apple:library:v1:${kind}`);
  const snapshot = Schema.decodeUnknownSync(AppleSnapshot)(await response.json());
  for (let i = items.length - 1; i >= 0; i--) {
    if (items[i]?.service === "apple_music" && items[i]?.kind === selected) {
      items.splice(i, 1);
    }
  }
  items.push(
    ...snapshot.items.map((item) => ({ ...item, service: "apple_music" as const, kind: selected })),
  );
}
await mkdir(".cache/library-tags", { recursive: true, mode: 0o700 });
const inventory = LibraryInventory.make({ capturedAt: new Date().toISOString(), items });
const path = ".cache/library-tags/inventory.json";
await writeFile(`${path}.next`, JSON.stringify(inventory), { mode: 0o600 });
await rename(`${path}.next`, path);
await writeFile(".cache/library-tags/playlist-seeds.json", JSON.stringify(playlistSeeds), {
  mode: 0o600,
});
const counts = new Map<string, number>();
for (const item of items) {
  const key = `${item.service}/${item.kind}`;
  counts.set(key, (counts.get(key) ?? 0) + 1);
}
console.log(JSON.stringify({ total: items.length, counts: Object.fromEntries(counts) }, null, 2));
