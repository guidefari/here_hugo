import { Effect, Option, Schema } from "effect";
import { writeFile, rename } from "node:fs/promises";
import { LibraryItem, LibraryKind, LibraryService } from "../../packages/spotify-api/saved-library";
import { Artist, musicBrainzClient } from "../../packages/spotify-api/musicbrainz";
import { normalizeMusicName } from "../../packages/spotify-api/music-matching";
import { TagSnapshot } from "../../packages/spotify-api/library-tags";
import { ArtistCandidate, artistTagKey } from "../../packages/spotify-api/library-tag-inference";

const root = ".cache/library-tags";
const inventory = Schema.decodeUnknownSync(
  Schema.Struct({
    items: Schema.Array(
      Schema.Struct({ ...LibraryItem.fields, service: LibraryService, kind: LibraryKind }),
    ),
  }),
)(await Bun.file(`${root}/inventory.json`).json());
const snapshot = Schema.decodeUnknownSync(TagSnapshot)(
  await Bun.file(`${root}/snapshot.json`).json(),
);
const candidates = new Map<string, ArtistCandidate>();
const weights = new Map<string, number>();
for (const item of inventory.items) {
  if (item.kind === "playlist") {
    continue;
  }
  const names = item.artistRefs?.length
    ? item.artistRefs.map((a) => a.name)
    : [item.kind === "artist" ? item.title : item.artist];
  for (const name of names) {
    const key = artistTagKey(name);
    weights.set(key, (weights.get(key) ?? 0) + 1);
  }
  if (item.service !== "spotify" && item.url) {
    const name = item.kind === "artist" ? item.title : item.artist;
    if (name.trim()) {
      const candidate = Schema.decodeUnknownOption(ArtistCandidate)({ name, source: item.url });
      if (candidate._tag === "Some") {
        candidates.set(artistTagKey(name), candidate.value);
      }
    }
  }
}
const client = musicBrainzClient(".cache/music-enrichment/providers", { cachedOnly: true });
const bindings = await Effect.runPromise(client.cachedIds());
const entities = new Map<string, Set<string>>();
for (const row of bindings) {
  if (row.mbid && !/^[a-zA-Z0-9]{22}$/.test(row.key.value)) {
    const name = normalizeMusicName(row.key.value);
    const ids = entities.get(name) ?? new Set<string>();
    ids.add(row.entity.value);
    entities.set(name, ids);
  }
}
for (const row of bindings) {
  const name = row.key.value;
  const key = artistTagKey(name);
  if (row.mbid && weights.has(key) && entities.get(normalizeMusicName(name))?.size === 1) {
    candidates.set(
      key,
      ArtistCandidate.make({ name, source: row.entity.value.replace(/^http:/, "https:") }),
    );
  }
}
const Result = Schema.Struct({ status: Schema.Number, body: Artist });
const artistRows = new Map<string, Map<string, typeof Artist.Type>>();
for await (const file of new Bun.Glob("artist-*.json").scan(".cache/music-enrichment/providers")) {
  const parsed = Schema.decodeUnknownOption(Result)(
    await Bun.file(`.cache/music-enrichment/providers/${file}`).json(),
  );
  if (Option.isNone(parsed) || parsed.value.status !== 200) {
    continue;
  }
  const artist = parsed.value.body;
  const key = artistTagKey(artist.name);
  const rows = artistRows.get(key) ?? new Map<string, typeof Artist.Type>();
  rows.set(artist.id, artist);
  artistRows.set(key, rows);
}
for (const [key, rows] of artistRows) {
  if (rows.size > 1) {
    candidates.delete(key);
    continue;
  }
  for (const artist of rows.values()) {
    if (weights.has(key)) {
      candidates.set(key, {
        name: artist.name,
        source: `https://musicbrainz.org/artist/${artist.id}`,
      });
    }
  }
}
const previous = Bun.file(`${root}/jev-candidates.json`);
const retained = new Map(
  ((await previous.exists())
    ? Schema.decodeUnknownSync(Schema.Array(ArtistCandidate))(await previous.json())
    : []
  ).map((candidate) => [artistTagKey(candidate.name), candidate]),
);
for (const [key, rows] of artistRows) {
  if (rows.size > 1) {
    retained.delete(key);
  }
}
for (const [key, row] of candidates) {
  if (
    !retained.has(key) &&
    !snapshot.subjects[key] &&
    !/^(?:various artists|unknown artist|unknown)$/i.test(row.name)
  ) {
    retained.set(key, row);
  }
}
const queue = [...retained.entries()]
  .sort(([a], [b]) => (weights.get(b) ?? 0) - (weights.get(a) ?? 0))
  .map(([, row]) => row);
const path = `${root}/jev-candidates.json`;
await writeFile(`${path}.next`, JSON.stringify(queue), { mode: 0o600 });
await rename(`${path}.next`, path);
console.log(JSON.stringify({ independentArtists: queue.length }));
