import { Effect, Option, Schema } from "effect";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Artist, musicBrainzClient } from "../../packages/spotify-api/musicbrainz";
import { normalizeMusicName } from "../../packages/spotify-api/music-matching";
import { LibraryItem, LibraryKind, LibraryService } from "../../packages/spotify-api/saved-library";
import { PlaylistEvidence, curatorSounds } from "../../packages/spotify-api/playlist-enrichment";
import { TagSnapshot, resolveTags } from "../../packages/spotify-api/library-tags";
import type { TagAssignment } from "../../packages/spotify-api/library-tags";
import { genresToTags } from "../../packages/spotify-api/library-tag-genres";
import { SoundReview } from "../../packages/spotify-api/sound-reviews";
import {
  ArtistCandidate,
  ArtistGuess,
  artistTagKey,
  inferredArtistTags,
} from "../../packages/spotify-api/library-tag-inference";

const root = ".cache/library-tags";
await mkdir(root, { recursive: true, mode: 0o700 });
const inventory = Schema.decodeUnknownSync(
  Schema.Struct({
    capturedAt: Schema.String,
    items: Schema.Array(
      Schema.Struct({ ...LibraryItem.fields, service: LibraryService, kind: LibraryKind }),
    ),
  }),
)(await Bun.file(`${root}/inventory.json`).json());
const atomic = async (name: string, value: unknown) => {
  const path = join(root, name);
  await writeFile(`${path}.next`, JSON.stringify(value), { mode: 0o600 });
  await rename(`${path}.next`, path);
};
const subjects: Record<string, TagAssignment> = {};
const add = (
  key: string,
  names: ReadonlyArray<string>,
  source: string,
  basis: TagAssignment["basis"],
) => {
  const tags = genresToTags(names);
  if (!tags.broad.length && !tags.sounds.length) {
    return;
  }
  const old = subjects[key];
  if (old?.basis === "artist-declared" && basis !== "artist-declared") {
    return;
  }
  const same = old?.basis === basis ? old : null;
  subjects[key] = {
    broad: [...new Set([...(same?.broad ?? []), ...tags.broad])].slice(0, 12),
    sounds: [...new Set([...(same?.sounds ?? []), ...tags.sounds])].slice(0, 24),
    basis,
    sources: [...new Set([...(same?.sources ?? []), source])].slice(0, 12),
  };
};
const artistsById = new Map<string, Set<string>>();
for (const item of inventory.items) {
  for (const artist of item.artistRefs ?? []) {
    const names = artistsById.get(artist.id) ?? new Set<string>();
    names.add(artist.name);
    artistsById.set(artist.id, names);
  }
}
for await (const file of new Bun.Glob("playlist-*.json").scan(".cache/music-enrichment")) {
  const parsed = Schema.decodeUnknownOption(PlaylistEvidence)(
    await Bun.file(`.cache/music-enrichment/${file}`).json(),
  );
  if (Option.isNone(parsed)) {
    continue;
  }
  for (const sample of parsed.value.samples) {
    for (const artist of sample.artists) {
      if (artist.id) {
        const names = artistsById.get(artist.id) ?? new Set<string>();
        names.add(artist.name);
        artistsById.set(artist.id, names);
      }
    }
  }
}
const provider = ".cache/music-enrichment/providers";
const client = musicBrainzClient(provider, { cachedOnly: true });
const bindings = await Effect.runPromise(client.cachedIds());
const byKey = new Map<string, Set<string>>();
for (const binding of bindings) {
  const key = binding.key.value;
  const entities = byKey.get(key) ?? new Set<string>();
  entities.add(binding.entity.value);
  byKey.set(key, entities);
}
const inventoryNames = new Set(
  inventory.items.flatMap((item) =>
    item.artistRefs?.length
      ? item.artistRefs.map((artist) => normalizeMusicName(artist.name))
      : [normalizeMusicName(item.kind === "artist" ? item.title : item.artist)],
  ),
);
for (const binding of bindings) {
  const key = binding.key.value;
  const genre = binding.genreName?.value;
  if (!genre || byKey.get(key)?.size !== 1) {
    continue;
  }
  const names =
    artistsById.get(key) ??
    (inventoryNames.has(normalizeMusicName(key)) ? new Set([key]) : new Set<string>());
  for (const name of names) {
    add(
      `artist:${normalizeMusicName(name)}`,
      [genre],
      binding.entity.value.replace(/^http:/, "https:"),
      "artist-associated",
    );
  }
}
const Result = Schema.Struct({ status: Schema.Number, body: Artist });
const artistIdsByName = new Map<string, Set<string>>();
const artistRows: Array<typeof Artist.Type> = [];
for await (const file of new Bun.Glob("artist-*.json").scan(provider)) {
  const parsed = Schema.decodeUnknownOption(Result)(await Bun.file(`${provider}/${file}`).json());
  if (Option.isNone(parsed) || parsed.value.status !== 200) {
    continue;
  }
  const artist = parsed.value.body;
  artistRows.push(artist);
  const key = normalizeMusicName(artist.name);
  const ids = artistIdsByName.get(key) ?? new Set<string>();
  ids.add(artist.id);
  artistIdsByName.set(key, ids);
}
for (const artist of artistRows) {
  if (artistIdsByName.get(normalizeMusicName(artist.name))?.size !== 1) {
    continue;
  }
  add(
    `artist:${normalizeMusicName(artist.name)}`,
    [...(artist.genres ?? []), ...(artist.tags ?? [])].flatMap((g) =>
      g.count > 0 ? [g.name] : [],
    ),
    `https://musicbrainz.org/artist/${artist.id}`,
    "artist-associated",
  );
}
const reviewedArtists = Schema.decodeUnknownSync(Schema.Array(SoundReview))(
  await Bun.file("apps/spotify/src/playlist-sound-reviews.json").json(),
);
for (const review of reviewedArtists) {
  const subject = review.subject;
  if (
    subject._tag === "Artist" &&
    subject.spotifyId &&
    artistsById.get(subject.spotifyId)?.has(subject.name)
  ) {
    const sameNames = [...artistsById].filter(([, names]) =>
      [...names].some((name) => normalizeMusicName(name) === normalizeMusicName(subject.name)),
    );
    if (sameNames.length === 1) {
      add(
        `artist:${normalizeMusicName(subject.name)}`,
        [review.sound],
        review.sourceUrl,
        "artist-associated",
      );
    }
  }
}
const Reviewed = Schema.Array(
  Schema.Struct({
    key: Schema.NonEmptyString,
    names: Schema.Array(Schema.NonEmptyString),
    source: Schema.String.check(Schema.isPattern(/^https:\/\//)),
    basis: Schema.Literals(["artist-declared", "release-metadata", "artist-associated"]),
  }),
);
const reviewedFile = Bun.file(`${root}/reviewed.json`);
if (await reviewedFile.exists()) {
  for (const row of Schema.decodeUnknownSync(Reviewed)(await reviewedFile.json())) {
    add(row.key, row.names, row.source, row.basis);
  }
}
const bandcampFile = Bun.file(`${root}/bandcamp-tags.json`);
if (await bandcampFile.exists()) {
  for (const row of Schema.decodeUnknownSync(Reviewed)(await bandcampFile.json())) {
    add(row.key, row.names, row.source, row.basis);
  }
}
const seedFile = Bun.file(`${root}/playlist-seeds.json`);
if (await seedFile.exists()) {
  const seeds = Schema.decodeUnknownSync(
    Schema.Array(
      Schema.Struct({
        key: Schema.String,
        names: Schema.Array(Schema.String),
      }),
    ),
  )(await seedFile.json());
  for (const seed of seeds) {
    add(seed.key, seed.names, seed.key, "existing");
  }
}
for (const item of inventory.items) {
  if (item.kind === "playlist" && item.url && !subjects[item.url]) {
    add(
      item.url,
      curatorSounds(item.title).map((s) => s.label),
      item.url,
      "existing",
    );
  }
}
const guessesFile = Bun.file(`${root}/jev-guesses.json`);
if (await guessesFile.exists()) {
  const candidates = Schema.decodeUnknownSync(Schema.Array(ArtistCandidate))(
    await Bun.file(`${root}/jev-candidates.json`).json(),
  );
  const allowed = new Map(candidates.map((candidate) => [artistTagKey(candidate.name), candidate]));
  for (const guess of Schema.decodeUnknownSync(Schema.Array(ArtistGuess))(
    await guessesFile.json(),
  )) {
    const key = artistTagKey(guess.name);
    const candidate = allowed.get(key);
    if (!candidate) {
      continue;
    }
    if (candidate.name !== guess.name || candidate.source !== guess.source) {
      throw new Error("Jev result does not match an independently sourced candidate");
    }
    if (!subjects[key]) {
      const tags = inferredArtistTags(guess);
      if (tags) {
        subjects[key] = tags;
      }
    }
  }
}
const appleFile = Bun.file(`${root}/apple-genres.json`);
if (await appleFile.exists()) {
  const taken = new Set(Object.keys(subjects));
  for (const row of Schema.decodeUnknownSync(Reviewed)(await appleFile.json())) {
    if (!taken.has(row.key)) {
      add(row.key, row.names, row.source, row.basis);
    }
  }
}
const snapshot = TagSnapshot.make({
  version: 1,
  generatedAt: new Date().toISOString(),
  attribution:
    "Wikidata CC0; MusicBrainz supplementary genre data CC BY-NC-SA 3.0 (https://creativecommons.org/licenses/by-nc-sa/3.0/); artist/release declarations linked per assignment. Automatic classifications, not audio analysis.",
  subjects,
});
const missing = new Map<string, { name: string; entries: number }>();
const counts = new Map<string, { total: number; tagged: number }>();
for (const item of inventory.items) {
  const group = `${item.service}/${item.kind}`;
  const count = counts.get(group) ?? { total: 0, tagged: 0 };
  count.total += 1;
  if (resolveTags(item, item.kind, snapshot)) {
    count.tagged += 1;
  } else {
    const names = item.artistRefs?.length
      ? item.artistRefs.map((artist) => artist.name)
      : [item.kind === "artist" ? item.title : item.artist];
    for (const name of names) {
      const key = normalizeMusicName(name);
      if (key) {
        const entry = missing.get(key) ?? { name, entries: 0 };
        entry.entries += 1;
        missing.set(key, entry);
      }
    }
  }
  counts.set(group, count);
}
await atomic("snapshot.json", snapshot);
await atomic(
  "missing-artists.json",
  [...missing.values()].sort((a, b) => b.entries - a.entries),
);
await atomic("coverage.json", Object.fromEntries(counts));
console.log(
  JSON.stringify(
    {
      subjects: Object.keys(subjects).length,
      coverage: Object.fromEntries(counts),
      topMissing: [...missing.values()].sort((a, b) => b.entries - a.entries).slice(0, 20),
    },
    null,
    2,
  ),
);
