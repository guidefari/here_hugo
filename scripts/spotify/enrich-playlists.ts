import { Effect, Option, Schema } from "effect";
import { makeSpotifyLayer, SpotifyRequest } from "@planetaryescape/opensound";
import { mkdir, writeFile, rename } from "node:fs/promises";
import {
  samplePositions,
  Position,
  SampleSize,
} from "../../packages/spotify-api/evidence-sampling";
import { musicBrainzClient } from "../../packages/spotify-api/musicbrainz";
import type { IdentifierBinding } from "../../packages/spotify-api/musicbrainz";
import { normalizeMusicName } from "../../packages/spotify-api/music-matching";
import {
  Enrichment,
  PlaylistEvidence,
  TrackEvidence,
  curatorSounds,
  emptyEnrichment,
  mergeSounds,
  canonicalSound,
} from "../../packages/spotify-api/playlist-enrichment";
import type { Sound } from "../../packages/spotify-api/playlist-enrichment";
import { Catalogue } from "../../apps/spotify/src/playlists";

const directory = ".cache/music-enrichment";
await mkdir(directory, { recursive: true, mode: 0o700 });
const atomic = async (path: string, value: unknown) => {
  await writeFile(`${path}.next`, JSON.stringify(value), { mode: 0o600 });
  await rename(`${path}.next`, path);
};
const cfToken = process.env.CLOUDFLARE_API_TOKEN;
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const cf = async (path: string) => {
  if (!cfToken || !account) {
    throw new Error("Cloudflare access unavailable");
  }
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, {
    headers: { Authorization: `Bearer ${cfToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) {
    throw new Error("Cloudflare read failed");
  }
  return r;
};
const getToken = async () => {
  const settings = Schema.decodeUnknownSync(
    Schema.Struct({
      result: Schema.Struct({
        bindings: Schema.Array(
          Schema.Struct({
            name: Schema.String,
            namespace_id: Schema.optionalKey(Schema.String),
          }),
        ),
      }),
    }),
  )(await (await cf("/workers/scripts/here-spotify-prod/settings")).json());
  const ns = settings.result.bindings.find((b) => b.name === "CURRENT")?.namespace_id;
  if (!ns) {
    throw new Error("Catalogue store missing");
  }
  return Schema.decodeUnknownSync(Schema.Struct({ access: Schema.NonEmptyString }))(
    await (await cf(`/storage/kv/namespaces/${ns}/values/grant`)).json(),
  ).access;
};
const catalogue = Schema.decodeUnknownSync(Catalogue)(
  await Bun.file("apps/spotify/src/playlist-catalog.json").json(),
);
const previous = Schema.decodeUnknownSync(Enrichment)(
  await Bun.file("apps/spotify/src/playlist-enrichment.json").json(),
);
const pendingOnly = process.argv.includes("--pending-only");
let token = "";
let tokenRead = 0;
const Track = Schema.Struct({
  id: Schema.optionalKey(Schema.String),
  external_ids: Schema.optionalKey(Schema.Struct({ isrc: Schema.optionalKey(Schema.String) })),
  name: Schema.String,
  artists: Schema.Array(
    Schema.Struct({ id: Schema.optionalKey(Schema.String), name: Schema.String }),
  ),
  album: Schema.optionalKey(Schema.Struct({ id: Schema.String, name: Schema.String })),
});
const Page = Schema.Struct({
  total: Schema.Number,
  items: Schema.Array(Schema.Struct({ item: Schema.Unknown })),
});
const row = Schema.decodeUnknownSync(TrackEvidence);
const evidencePath = (id: string) => `${directory}/playlist-${id}.json`;
const evidence: Array<typeof PlaylistEvidence.Type> = [];
const position = Schema.decodeUnknownSync(Position);
const sampleSize = Schema.decodeUnknownSync(SampleSize)(24);
for (const [index, p] of catalogue.playlists.entries()) {
  const file = Bun.file(evidencePath(p.id));
  if (await file.exists()) {
    const cached = Schema.decodeUnknownSync(PlaylistEvidence)(await file.json());
    if (
      cached.id === p.id &&
      cached.tracks === p.tracks &&
      (process.argv.includes("--cached-evidence") ||
        (cached.sampleSource === "live-sampled" &&
          cached.samples.every((sample) => sample.trackId !== undefined)) ||
        (pendingOnly && !!previous.playlists[p.id]?.sounds.length))
    ) {
      evidence.push({ ...cached, title: p.title, description: p.description });
      continue;
    }
  }
  const samples: Array<typeof TrackEvidence.Type> = [];
  let failed = false;
  const requested = samplePositions(
    Array.from({ length: p.tracks }, (_, i) => position(i)),
    p.id,
    sampleSize,
  );
  const offsets = process.argv.includes("--cached-evidence")
    ? []
    : [...new Set(requested.map((i) => Math.floor(i / 50) * 50))];
  if (process.argv.includes("--cached-evidence")) {
    failed = true;
  }
  for (const offset of offsets) {
    if (Date.now() - tokenRead > 60_000) {
      token = await getToken();
      tokenRead = Date.now();
    }
    const result = await Effect.gen(function* () {
      const client = yield* SpotifyRequest;
      return yield* client.getJsonWithSchema(`/playlists/${p.id}/items`, Page, {
        query: { offset, limit: 50 },
      });
    }).pipe(
      Effect.provide(
        makeSpotifyLayer(
          { retry: { maxRetries: 2, baseDelayMs: 1000, maxDelayMs: 30_000 } },
          { accessToken: token },
        ),
      ),
      Effect.timeout("35 seconds"),
      Effect.match({ onFailure: () => null, onSuccess: (value) => value }),
      Effect.runPromise,
    );
    await Bun.sleep(1000);
    if (!result) {
      failed = true;
      break;
    }
    for (const [i, item] of result.items.entries()) {
      const parsed = Schema.decodeUnknownOption(Track)(item.item);
      if (Option.isSome(parsed) && requested.includes(position(offset + i))) {
        samples.push(
          row({
            position: offset + i,
            title: parsed.value.name,
            artists: parsed.value.artists,
            album: parsed.value.album ?? null,
            trackId: parsed.value.id ?? null,
            isrc: parsed.value.external_ids?.isrc ?? null,
          }),
        );
      }
    }
  }
  if (failed) {
    samples.length = 0;
    const Source = Schema.Struct({
      playlists: Schema.Array(
        Schema.Struct({ id: Schema.String, samples: Schema.Array(Schema.String) }),
      ),
    });
    const old = Schema.decodeUnknownSync(Source)(
      await Bun.file(".cache/music-public-source.json").json(),
    ).playlists.find((v) => v.id === p.id);
    for (const [i, text] of (old?.samples ?? []).entries()) {
      const split = text.lastIndexOf(" / ");
      if (split >= 0) {
        samples.push(
          row({
            position: i,
            title: text.slice(0, split),
            artists: [{ name: text.slice(split + 3) }],
            album: null,
          }),
        );
      }
    }
  }
  const item = Schema.decodeUnknownSync(PlaylistEvidence)({
    id: p.id,
    title: p.title,
    description: p.description,
    tracks: p.tracks,
    samples,
    sampleSource: failed ? "cached-opening" : "live-sampled",
  });
  await atomic(evidencePath(p.id), item);
  evidence.push(item);
  if (index % 20 === 0) {
    console.log(`Evidence ${index + 1}/${catalogue.playlists.length}`);
  }
}
console.log(`Evidence ready: ${evidence.length} playlists`);
if (process.argv.includes("--evidence-only")) {
  console.log(
    JSON.stringify({
      playlists: evidence.length,
      samples: evidence.reduce((count, p) => count + p.samples.length, 0),
    }),
  );
  process.exit(0);
}
await mkdir(`${directory}/providers`, { recursive: true, mode: 0o700 });
const cachedProviders = process.argv.includes("--providers-cached");
const client = musicBrainzClient(`${directory}/providers`, { cachedOnly: cachedProviders });
const artists = new Map<string, { name: string; spotify: string | undefined }>();
const albums = new Map<string, { name: string }>();
const priorityArtists = new Set<string>();
const priorityAlbums = new Set<string>();
for (const p of evidence) {
  for (const t of p.samples) {
    for (const a of t.artists) {
      artists.set(a.id ?? a.name, { name: a.name, spotify: a.id });
      if (!previous.playlists[p.id]?.sounds.length) {
        priorityArtists.add(a.id ?? a.name);
      }
    }
    if (t.album) {
      albums.set(t.album.id, { name: t.album.name });
      if (!previous.playlists[p.id]?.sounds.length) {
        priorityAlbums.add(t.album.id);
      }
    }
  }
}
const artistIds = new Map<string, Set<string>>();
const albumIds = new Map<string, Set<string>>();
const pendingIdentities = new Set<string>();
const wikiFacts = new Map<string, Map<string, Set<string>>>();
const pendingEvidence = evidence.filter(
  (p) => !previous.playlists[p.id]?.sounds.length && p.tracks > 0,
);
const sourceById = new Map(pendingEvidence.map((p) => [p.id, p]));
const owners = new Map<string, Set<string>>();
const priorities = new Map<string, number>();
for (let position = 0; position < 24; position++) {
  for (const playlist of pendingEvidence) {
    const track = playlist.samples[position];
    if (!track) {
      continue;
    }
    const keys = track.artists.map((a) => `artist:${a.id ?? a.name}`);
    if (track.album) {
      keys.push(`album:${track.album.id}`);
    }
    for (const key of keys) {
      const ids = owners.get(key) ?? new Set<string>();
      ids.add(playlist.id);
      owners.set(key, ids);
      if (!priorities.has(key)) {
        priorities.set(key, priorities.size);
      }
    }
  }
}
const otherProgress = Schema.decodeUnknownOption(Enrichment)(
  await Bun.file(`${directory}/recording-result.json`)
    .json()
    .catch(() => null),
);
const alreadyRecovered = new Set<string>();
if (Option.isSome(otherProgress) && otherProgress.value.sourceCapturedAt === catalogue.capturedAt) {
  for (const [id, entry] of Object.entries(otherProgress.value.playlists)) {
    if (entry.sounds.length) {
      alreadyRecovered.add(id);
    }
  }
}
function needsLookup(key: string, kind: "artist" | "album" | "name") {
  if (!pendingOnly) {
    return true;
  }
  const prefix = kind === "album" ? "album" : "artist";
  return [...(owners.get(`${prefix}:${key}`) ?? [])].some((id) => {
    if (alreadyRecovered.has(id)) {
      return false;
    }
    const playlist = sourceById.get(id);
    if (!playlist) {
      return false;
    }
    return !playlist.samples.some(
      (track) =>
        track.artists.some((a) => wikiSounds(a.id ?? a.name, "artist-associated").length > 0) ||
        (track.album && wikiSounds(track.album.id, "release-group").length > 0),
    );
  });
}
function ingest(
  item: IdentifierBinding,
  kind: "artist" | "album" | "name",
  target: Map<string, Set<string>>,
) {
  const key = item.key.value;
  const ids = target.get(key) ?? new Set<string>();
  if (item.mbid) {
    ids.add(item.mbid.value);
  }
  target.set(key, ids);
  const factKey = `${kind === "album" ? "album" : "artist"}:${key}`;
  const entities = wikiFacts.get(factKey) ?? new Map<string, Set<string>>();
  const tags = entities.get(item.entity.value) ?? new Set<string>();
  if (item.genreName) {
    tags.add(item.genreName.value);
  }
  entities.set(item.entity.value, tags);
  wikiFacts.set(factKey, entities);
}
for (const item of await Effect.runPromise(client.cachedIds())) {
  const key = item.key.value;
  if (artists.has(key) && !albums.has(key)) {
    ingest(item, "artist", artistIds);
  }
  if (albums.has(key) && !artists.has(key)) {
    ingest(item, "album", albumIds);
  }
}
async function resolve(
  keys: Array<string>,
  kind: "artist" | "album" | "name",
  target: Map<string, Set<string>>,
) {
  const priority = kind === "album" ? priorityAlbums : priorityArtists;
  const unresolved = keys.filter((key) => !target.has(key) && (!pendingOnly || priority.has(key)));
  const prefix = kind === "album" ? "album" : "artist";
  if (pendingOnly) {
    unresolved.sort(
      (a, b) =>
        (priorities.get(`${prefix}:${a}`) ?? Infinity) -
        (priorities.get(`${prefix}:${b}`) ?? Infinity),
    );
  }
  let consecutiveFailures = 0;
  for (let i = 0; i < unresolved.length; i += 8) {
    const batch = unresolved.slice(i, i + 8).filter((key) => needsLookup(key, kind));
    if (!batch.length) {
      continue;
    }
    const result = await Effect.runPromise(
      client.ids(batch, kind).pipe(
        Effect.match({
          onSuccess: (bindings) => ({ bindings, failed: false }),
          onFailure: () => ({ bindings: [], failed: true }),
        }),
      ),
    );
    if (result.failed) {
      for (const key of batch) {
        pendingIdentities.add(key);
      }
      if (!cachedProviders && ++consecutiveFailures >= 3) {
        for (const key of unresolved.slice(i + 8)) {
          pendingIdentities.add(key);
        }
        console.log(
          `Identifier provider unavailable during ${kind}; remaining lookups retained for retry`,
        );
        break;
      }
    } else {
      consecutiveFailures = 0;
    }
    for (const item of result.bindings) {
      ingest(item, kind, target);
    }
    console.log(`Identifiers ${kind}: ${Math.min(i + 8, unresolved.length)}/${unresolved.length}`);
  }
}
await resolve(
  [...artists].flatMap(([id, a]) => (a.spotify ? [id] : [])),
  "artist",
  artistIds,
);
await resolve(
  [...artists].flatMap(([id, a]) => (a.spotify ? [] : [id])),
  "name",
  artistIds,
);
await resolve([...albums.keys()], "album", albumIds);
console.log(`Resolved identities: ${artistIds.size} artist keys, ${albumIds.size} album keys`);
const artistSounds = new Map<string, Array<typeof Sound.Type>>();
const albumSounds = new Map<string, Array<typeof Sound.Type>>();
let errors = 0;
function wikiSounds(key: string, basis: "release-group" | "artist-associated") {
  const facts = wikiFacts.get(`${basis === "release-group" ? "album" : "artist"}:${key}`);
  if (facts?.size !== 1) {
    return [];
  }
  return [...facts].flatMap(([url, names]) =>
    [...names].flatMap((name) => {
      const sound = canonicalSound(name);
      return sound
        ? [
            {
              ...sound,
              support: 1,
              basis,
              scope: "contains",
              sources: [url.replace("http:", "https:")],
            } satisfies typeof Sound.Type,
          ]
        : [];
    }),
  );
}
const pick = (
  tags: ReadonlyArray<{ name: string; count: number }>,
  url: string,
  basis: "release-group" | "artist-associated",
) => {
  const maximum = Math.max(0, ...tags.map((t) => t.count));
  return tags
    .filter((t) => t.count > 0 && t.count >= maximum * 0.2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .flatMap((t) => {
      const sound = canonicalSound(t.name);
      return sound
        ? [
            {
              ...sound,
              support: 1,
              basis,
              scope: "contains",
              sources: [url],
            } satisfies typeof Sound.Type,
          ]
        : [];
    });
};
for (const [key, a] of artists) {
  const known = wikiSounds(key, "artist-associated");
  if (known.length) {
    artistSounds.set(key, known);
  }
  if (process.argv.includes("--wikidata-first")) {
    continue;
  }
  const matches = [];
  for (const id of artistIds.get(key) ?? []) {
    try {
      const found = await Effect.runPromise(client.artist(id));
      if (found && normalizeMusicName(found.name) === normalizeMusicName(a.name)) {
        matches.push(found);
      }
    } catch {
      errors++;
      if (errors >= 3) {
        throw new Error("Metadata provider unavailable; cached progress is retained for resume");
      }
    }
  }
  if (matches.length === 1) {
    const matched = matches[0];
    if (matched) {
      const sounds = pick(
        matched.genres ?? [],
        `https://musicbrainz.org/artist/${matched.id}`,
        "artist-associated",
      );
      if (sounds.length) {
        artistSounds.set(key, sounds);
      }
    }
  }
}
console.log(
  `Artist genres ready: ${artistSounds.size}/${artists.size}; provider failures: ${errors}`,
);
for (const [key, a] of albums) {
  const known = wikiSounds(key, "release-group");
  if (known.length) {
    albumSounds.set(key, known);
  }
  if (process.argv.includes("--wikidata-first")) {
    continue;
  }
  const matches = [];
  for (const id of albumIds.get(key) ?? []) {
    try {
      const found = await Effect.runPromise(client.releaseGroup(id));
      if (found && normalizeMusicName(found.title) === normalizeMusicName(a.name)) {
        matches.push(found);
      }
    } catch {
      errors++;
      if (errors >= 3) {
        throw new Error("Metadata provider unavailable; cached progress is retained for resume");
      }
    }
  }
  if (matches.length === 1) {
    const matched = matches[0];
    if (matched) {
      const sounds = pick(
        matched.genres ?? [],
        `https://musicbrainz.org/release-group/${matched.id}`,
        "release-group",
      );
      if (sounds.length) {
        albumSounds.set(key, sounds);
      }
    }
  }
}
const output: typeof Enrichment.Type = emptyEnrichment();
const playlists: Record<string, (typeof Enrichment.Type.playlists)[string]> = {};
for (const p of evidence) {
  const existing = previous.playlists[p.id];
  if (pendingOnly && existing?.sounds.length) {
    playlists[p.id] = existing;
    continue;
  }
  const sounds: Array<typeof Sound.Type> = curatorSounds(p.title);
  let matchedSamples = 0;
  for (const t of p.samples) {
    let associated = t.album ? albumSounds.get(t.album.id) : undefined;
    if (!associated?.length) {
      associated = t.artists.flatMap((a) => artistSounds.get(a.id ?? a.name) ?? []);
    }
    if (associated?.length) {
      matchedSamples++;
    }
    sounds.push(...mergeSounds(associated ?? []).map((s) => ({ ...s, support: 1 })));
  }
  const merged = mergeSounds(sounds);
  let status: (typeof Enrichment.Type.playlists)[string]["status"] = "needs-evidence";
  if (merged.length) {
    status = "tagged";
  } else if (p.tracks === 0) {
    status = "empty";
  } else if (
    p.samples.some(
      (t) =>
        t.artists.some((a) => pendingIdentities.has(a.id ?? a.name)) ||
        (t.album && pendingIdentities.has(t.album.id)),
    )
  ) {
    status = "provider-retry";
  }
  playlists[p.id] = {
    sounds: merged.slice(0, 12),
    observedTracks: p.samples.length,
    matchedSamples,
    status,
    nextAction: nextAction(status, p.samples.length),
  };
}
const hasMusicBrainz = Object.values(playlists).some((p) =>
  p.sounds.some((s) => s.sources.some((url) => url.startsWith("https://musicbrainz.org/"))),
);
function nextAction(
  status: (typeof Enrichment.Type.playlists)[string]["status"],
  observed: number,
): (typeof Enrichment.Type.playlists)[string]["nextAction"] {
  if (status === "empty") {
    return "empty-playlist";
  }
  if (status === "tagged") {
    return "review-associations";
  }
  if (status === "provider-retry") {
    return "resolve-provider";
  }
  return observed > 0 ? "review-unmapped-genres" : "recover-samples";
}
const enriched = {
  ...output,
  sourceCapturedAt: catalogue.capturedAt,
  generatedAt: new Date().toISOString(),
  playlists,
  attribution: hasMusicBrainz
    ? output.attribution
    : "Genre and identity associations: Wikidata contributors (CC0).",
  license: hasMusicBrainz ? output.license : "https://creativecommons.org/publicdomain/zero/1.0/",
};
const decoded = Schema.decodeUnknownSync(Enrichment)(enriched);
await atomic(`${directory}/${cachedProviders ? "preview" : "result"}.json`, decoded);
if (process.argv.includes("--write-local")) {
  await atomic("apps/spotify/src/playlist-enrichment.json", decoded);
}
console.log(
  JSON.stringify({
    playlists: evidence.length,
    tagged: Object.values(playlists).filter((p) => p.sounds.length).length,
    matchedArtists: artistSounds.size,
    matchedAlbums: albumSounds.size,
    providerErrors: errors,
  }),
);
