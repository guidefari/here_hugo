import { Option, Schema } from "effect";
import { rename, writeFile } from "node:fs/promises";
import { Catalogue } from "../../apps/spotify/src/playlists";
import { taxonomyVersion } from "../../apps/spotify/src/music-taxonomy";
import {
  Enrichment,
  PlaylistEvidence,
  curatorSounds,
  mergeSounds,
} from "../../packages/spotify-api/playlist-enrichment";
import { SoundReview, reviewedSound } from "../../packages/spotify-api/sound-reviews";
import { supplementaryLicense } from "../../packages/spotify-api/music-matching";

const directory = ".cache/music-enrichment";
const source = Schema.decodeUnknownSync(Catalogue)(
  await Bun.file("apps/spotify/src/playlist-catalog.json").json(),
);
const baseline = Schema.decodeUnknownSync(Enrichment)(
  await Bun.file("apps/spotify/src/playlist-enrichment.json").json(),
);
if (baseline.sourceCapturedAt !== source.capturedAt) {
  throw new Error("Source capture mismatch");
}
const candidates: Array<typeof Enrichment.Type> = [];
for (const name of ["result", "preview", "recording-result"]) {
  const file = Bun.file(`${directory}/${name}.json`);
  if (!(await file.exists())) {
    continue;
  }
  const decoded = Schema.decodeUnknownOption(Enrichment)(await file.json());
  if (Option.isSome(decoded) && decoded.value.sourceCapturedAt === source.capturedAt) {
    candidates.push(decoded.value);
  }
}
const reviews = Schema.decodeUnknownSync(Schema.Array(SoundReview))(
  await Bun.file("apps/spotify/src/playlist-sound-reviews.json").json(),
);
const playlists: Record<string, (typeof Enrichment.Type.playlists)[string]> = {};
for (const playlist of source.playlists) {
  const existing = baseline.playlists[playlist.id];
  if (!existing) {
    throw new Error(`Missing baseline assessment: ${playlist.id}`);
  }
  let entry = existing;
  if (!entry.sounds.length) {
    for (const candidate of candidates) {
      const recovered = candidate.playlists[playlist.id];
      if (recovered?.sounds.length) {
        entry = recovered;
        break;
      }
    }
  }
  if (!entry.sounds.length && playlist.tracks > 0) {
    const evidence = Schema.decodeUnknownSync(PlaylistEvidence)(
      await Bun.file(`${directory}/playlist-${playlist.id}.json`).json(),
    );
    if (evidence.id !== playlist.id || evidence.title !== playlist.title) {
      throw new Error(`Stale playlist evidence: ${playlist.id}`);
    }
    const sounds = mergeSounds([
      ...curatorSounds(evidence.title),
      ...reviews.flatMap((review) => reviewedSound(evidence, review)),
    ]);
    if (sounds.length) {
      entry = {
        sounds,
        observedTracks: evidence.samples.length,
        matchedSamples: Math.max(0, ...sounds.map((sound) => sound.support)),
        status: "tagged",
        nextAction: "review-associations",
      };
    }
  }
  playlists[playlist.id] = entry;
}
const combined = Schema.decodeUnknownSync(Enrichment)({
  ...baseline,
  generatedAt: new Date().toISOString(),
  taxonomyVersion,
  playlists,
  attribution:
    "Genre associations: MusicBrainz contributors (CC BY-NC-SA 3.0), Wikidata contributors (CC0), and linked editorial sources.",
  license: supplementaryLicense,
});
const pending = source.playlists.filter(
  (playlist) => playlist.tracks > 0 && !playlists[playlist.id]?.sounds.length,
);
async function atomic(path: string) {
  await writeFile(`${path}.next`, JSON.stringify(combined), { mode: 0o600 });
  await rename(`${path}.next`, path);
}
await atomic(`${directory}/combined.json`);
if (process.argv.includes("--write-local")) {
  if (pending.length) {
    throw new Error(`Refusing incomplete promotion: ${pending.length} nonempty playlists`);
  }
  await atomic("apps/spotify/src/playlist-enrichment.json");
}
console.log(
  JSON.stringify({
    tagged: Object.values(playlists).filter((entry) => entry.sounds.length).length,
    pending: pending.map((playlist) => ({ id: playlist.id, title: playlist.title })),
    empty: source.playlists.filter((playlist) => playlist.tracks === 0).length,
  }),
);
