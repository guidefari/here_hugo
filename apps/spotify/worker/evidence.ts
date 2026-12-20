import { qualifiesForScrobble, recordingMatch } from "@planetaryescape/opensound";
import type { Recording } from "@planetaryescape/opensound";
import { Effect, Match, Schema } from "effect";
import { musicJob } from "@here/telemetry/music";
import type { Report } from "./monitor/collectors";
import { completedLikes } from "../../../packages/spotify-api/liked-songs";
import { atlasYears } from "../shared/atlas";
import type { Atlas } from "../shared/atlas";
import { Snapshot, snapshotKey } from "./apple-snapshot";
import { readAtlas, visibleAtlas } from "./atlas";
import { listeningVisibility } from "./listening-visibility";
import { directory, directoryKey } from "./recording-directory";
import type { Store } from "./poll";

const base = "listening:evidence:v1";
const decodeApple = Schema.decodeUnknownSync(Schema.fromJsonString(Snapshot));
const decodeIndex = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      created: Schema.Int,
      durations: Schema.Record(Schema.String, Schema.Int),
    }),
  ),
);
const decodeState = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      created: Schema.Int,
      remaining: Schema.Array(Schema.String),
    }),
  ),
);

type AppleRecording = Recording & { readonly url: string | null };
type SpotifyRecording = Recording & { readonly trackId: string };
const code = (song: Recording) => song.isrc?.trim().toUpperCase().replaceAll("-", "");

export function recordingIndex(
  spotify: ReadonlyArray<SpotifyRecording>,
  apple: ReadonlyArray<AppleRecording>,
) {
  const candidates = new Map<string, Array<AppleRecording>>();
  for (const song of apple) {
    const id = code(song);
    if (!id || !song.url) {
      continue;
    }
    const group = candidates.get(id) ?? [];
    group.push(song);
    candidates.set(id, group);
  }
  const durations: Record<string, number> = {};
  const links: Record<string, ReadonlyArray<string>> = {};
  for (const track of spotify) {
    const uri = `spotify:track:${track.trackId}`;
    if (track.durationMs && track.durationMs > 0) {
      durations[uri] = track.durationMs;
    }
    const id = code(track);
    if (!id) {
      continue;
    }
    const matches = new Set<string>();
    for (const candidate of candidates.get(id) ?? []) {
      if (candidate.url && recordingMatch(track, candidate) === "isrc") {
        matches.add(candidate.url);
      }
    }
    if (matches.size) {
      links[uri] = [...matches];
    }
  }
  return { durations, links };
}

export function scrobbleCounts(data: Atlas, durations: Readonly<Record<string, number>>) {
  const lengths = data.tracks.map(([uri]) => durations[uri] ?? null);
  let qualified = 0;
  let belowThreshold = 0;
  let unknown = 0;
  for (const [, id, ms] of data.rows) {
    const result = ms === null ? null : qualifiesForScrobble(lengths[id] ?? null, ms);
    if (result === null) {
      unknown++;
    } else if (result) {
      qualified++;
    } else {
      belowThreshold++;
    }
  }
  return { qualified, belowThreshold, unknown };
}

export async function deriveEvidence(store: Store, now: number) {
  const raw = await store.get(`${base}:state`);
  const state = raw ? decodeState(raw) : null;
  if (!state || now - state.created >= 86_400_000) {
    const likes = await completedLikes(store);
    if (!likes) {
      return "waiting";
    }
    const library = await store.get(snapshotKey("track"));
    if (!library) {
      return "waiting";
    }
    const apple = decodeApple(library);
    const index = recordingIndex(likes.tracks, apple.items);
    if (!Object.keys(index.durations).length) {
      return "waiting";
    }
    await store.put(
      `${base}:index`,
      JSON.stringify({
        created: now,
        spotifyChecked: likes.completed,
        appleChecked: apple.checked,
        ...index,
      }),
    );
    await store.put(directoryKey, JSON.stringify(directory(likes.tracks, apple.items, index)));
    await store.put(`${base}:state`, JSON.stringify({ created: now, remaining: atlasYears }));
    return "indexed";
  }
  const year = state.remaining.at(-1);
  if (!year) {
    return "current";
  }
  const saved = await store.get(`${base}:index`);
  if (!saved) {
    return "waiting";
  }
  const index = decodeIndex(saved);
  if (index.created !== state.created) {
    return "waiting";
  }
  const data = await readAtlas(store, year);
  if (!data) {
    throw new Error("Missing listening archive");
  }
  const hidden = await Effect.runPromise(listeningVisibility(store));
  const counts = scrobbleCounts(visibleAtlas(data, hidden), index.durations);
  await store.put(`${base}:${year}`, JSON.stringify({ created: state.created, ...counts }));
  await store.put(
    `${base}:state`,
    JSON.stringify({ ...state, remaining: state.remaining.slice(0, -1) }),
  );
  return state.remaining.length === 1 ? "completed" : "counted";
}

export async function pollEvidence(store: Store, now: number, report: Report) {
  const job = musicJob("listening.evidence", "history");
  const action = await deriveEvidence(store, now).catch((): "failed" => "failed");
  const record = async (marker: "complete" | "progress") => {
    await report("evidence", marker);
    await job.finish(true);
  };
  await Match.value(action).pipe(
    Match.whenOr("waiting", "current", () => undefined),
    Match.whenOr("indexed", "counted", () => record("progress")),
    Match.when("completed", () => record("complete")),
    Match.when("failed", () => job.finish(false, "storage")),
    Match.exhaustive,
  );
}
