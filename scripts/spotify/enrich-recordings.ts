import { Effect, Option, Schema } from "effect";
import { mkdir, writeFile, rename } from "node:fs/promises";
import { Catalogue } from "../../apps/spotify/src/playlists";
import {
  Enrichment,
  PlaylistEvidence,
  mergeSounds,
} from "../../packages/spotify-api/playlist-enrichment";
import type { Sound } from "../../packages/spotify-api/playlist-enrichment";
import { musicBrainzClient } from "../../packages/spotify-api/musicbrainz";
import { musicBrainzSounds } from "../../packages/spotify-api/musicbrainz-sounds";
import {
  normalizeMusicName,
  supplementaryLicense,
} from "../../packages/spotify-api/music-matching";
import { SoundReview, reviewedSound } from "../../packages/spotify-api/sound-reviews";
import { taxonomyVersion } from "../../apps/spotify/src/music-taxonomy";

const directory = ".cache/music-enrichment";
const path = `${directory}/recording-result.json`;
const source = Schema.decodeUnknownSync(Catalogue)(
  await Bun.file("apps/spotify/src/playlist-catalog.json").json(),
);
const baselinePath = process.argv.includes("--resume-combined")
  ? `${directory}/combined.json`
  : "apps/spotify/src/playlist-enrichment.json";
const baseline = Schema.decodeUnknownSync(Enrichment)(await Bun.file(baselinePath).json());
if (source.capturedAt !== baseline.sourceCapturedAt) {
  throw new Error("Source capture mismatch");
}
const entries = { ...baseline.playlists };
await mkdir(`${directory}/providers`, { recursive: true, mode: 0o700 });
if (await Bun.file(path).exists()) {
  const previous = Schema.decodeUnknownOption(Enrichment)(await Bun.file(path).json());
  if (Option.isSome(previous) && previous.value.sourceCapturedAt === source.capturedAt) {
    for (const [id, entry] of Object.entries(previous.value.playlists)) {
      if (!entries[id]?.sounds.length && entry.sounds.length) {
        entries[id] = entry;
      }
    }
  }
}
const client = musicBrainzClient(`${directory}/providers`);
const reviews = Schema.decodeUnknownSync(Schema.Array(SoundReview))(
  await Bun.file("apps/spotify/src/playlist-sound-reviews.json").json(),
);
let matched = 0;
let failures = 0;
let consecutiveFailures = 0;
async function persist() {
  const enriched: typeof Enrichment.Type = {
    ...baseline,
    generatedAt: new Date().toISOString(),
    taxonomyVersion,
    playlists: entries,
    attribution:
      "Genre associations: MusicBrainz contributors (CC BY-NC-SA 3.0), Wikidata contributors (CC0), and linked editorial sources.",
    license: supplementaryLicense,
  };
  await writeFile(`${path}.next`, JSON.stringify(enriched), { mode: 0o600 });
  await rename(`${path}.next`, path);
  if (process.argv.includes("--write-local")) {
    await writeFile("apps/spotify/src/playlist-enrichment.json.next", JSON.stringify(enriched), {
      mode: 0o600,
    });
    await rename(
      "apps/spotify/src/playlist-enrichment.json.next",
      "apps/spotify/src/playlist-enrichment.json",
    );
  }
}
for (const [index, p] of source.playlists.entries()) {
  if (entries[p.id]?.sounds.length || p.tracks === 0) {
    continue;
  }
  const evidence = Schema.decodeUnknownSync(PlaylistEvidence)(
    await Bun.file(`${directory}/playlist-${p.id}.json`).json(),
  );
  const sounds: Array<typeof Sound.Type> = [];
  for (const review of reviews.filter(
    (review) => review.playlistId === undefined || review.playlistId === p.id,
  )) {
    sounds.push(...reviewedSound(evidence, review));
  }
  let matchedSamples = 0;
  let lookups = 0;
  let playlistFailure = false;
  const seen = new Set<string>();
  for (const track of evidence.samples) {
    if (sounds.length) {
      break;
    }
    const code = track.isrc;
    if (!code || seen.has(code)) {
      continue;
    }
    seen.add(code);
    lookups++;
    try {
      const found = await Effect.runPromise(client.isrc(code));
      if (!found) {
        consecutiveFailures = 0;
        continue;
      }
      const identities = new Map<string, Map<string, { id: string; name: string }>>();
      for (const recording of found.recordings) {
        for (const credit of recording["artist-credit"] ?? []) {
          const ref = track.artists.find(
            (a) =>
              normalizeMusicName(a.name) === normalizeMusicName(credit.artist.name) ||
              (credit.name !== undefined &&
                normalizeMusicName(a.name) === normalizeMusicName(credit.name)),
          );
          if (!ref) {
            continue;
          }
          const key = ref.id ?? ref.name;
          const candidates = identities.get(key) ?? new Map<string, { id: string; name: string }>();
          candidates.set(credit.artist.id, credit.artist);
          identities.set(key, candidates);
        }
      }
      const associated: Array<typeof Sound.Type> = [];
      for (const candidates of identities.values()) {
        if (candidates.size !== 1) {
          continue;
        }
        const identity = [...candidates.values()][0];
        if (!identity) {
          continue;
        }
        const artist = await Effect.runPromise(client.artist(identity.id));
        if (artist && normalizeMusicName(artist.name) === normalizeMusicName(identity.name)) {
          associated.push(...musicBrainzSounds(artist, "artist"));
        }
      }
      if (!associated.length) {
        const candidates = found.recordings.filter(
          (r) => normalizeMusicName(r.title) === normalizeMusicName(track.title),
        );
        if (candidates.length === 1 && identities.size > 0) {
          const candidate = candidates[0];
          if (candidate) {
            const recording = await Effect.runPromise(client.recording(candidate.id));
            if (recording) {
              associated.push(...musicBrainzSounds(recording, "recording"));
              if (!associated.length) {
                for (const release of recording.releases ?? []) {
                  const group = release["release-group"];
                  if (
                    !group ||
                    !track.album ||
                    normalizeMusicName(group.title) !== normalizeMusicName(track.album.name)
                  ) {
                    continue;
                  }
                  const album = await Effect.runPromise(client.releaseGroup(group.id));
                  if (album) {
                    associated.push(...musicBrainzSounds(album, "release-group"));
                  }
                  if (associated.length) {
                    break;
                  }
                }
              }
            }
          }
        }
      }
      consecutiveFailures = 0;
      if (associated.length) {
        sounds.push(...mergeSounds(associated).map((sound) => ({ ...sound, support: 1 })));
        matchedSamples++;
        break;
      }
    } catch {
      playlistFailure = true;
      failures++;
      consecutiveFailures++;
      if (consecutiveFailures >= 3) {
        break;
      }
    }
  }
  const existing = entries[p.id];
  if (!existing) {
    throw new Error("Missing playlist assessment");
  }
  if (sounds.length) {
    entries[p.id] = {
      ...existing,
      sounds: mergeSounds(sounds),
      status: "tagged",
      nextAction: "review-associations",
      observedTracks: evidence.samples.length,
      matchedSamples,
    };
    matched++;
  } else {
    entries[p.id] = {
      ...existing,
      observedTracks: evidence.samples.length,
      status: playlistFailure ? "provider-retry" : "needs-evidence",
      nextAction: playlistFailure ? "resolve-provider" : "review-unmapped-genres",
    };
  }
  await persist();
  console.log(
    JSON.stringify({
      playlist: index + 1,
      total: source.playlists.length,
      newlyTagged: matched,
      tagged: Object.values(entries).filter((entry) => entry.sounds.length).length,
      samples: evidence.samples.length,
      lookups,
      failures,
    }),
  );
  if (consecutiveFailures >= 3) {
    console.log("Provider unavailable; saved progress can be resumed");
    break;
  }
}
await persist();
console.log(
  JSON.stringify({
    complete: Object.values(entries).every((p) => p.sounds.length || p.status === "empty"),
    tagged: Object.values(entries).filter((p) => p.sounds.length).length,
    remaining: Object.values(entries).filter((p) => !p.sounds.length && p.status !== "empty")
      .length,
    failures,
  }),
);
