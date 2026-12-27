import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Schema } from "effect";
import { readListeningArchive } from "../../../packages/spotify-api/listening-archive-d1";
import { ListeningCursor } from "../../../packages/spotify-api/listening";
import { atlasYears, countsAsPlay, liveFrom } from "../shared/atlas";
import { LabelPlays, labelKey } from "../shared/labels";
import { readAtlas, visibleAtlas } from "./atlas";
import { listeningVisibility } from "./listening-visibility";
import type { Store } from "./poll";

export const playsKey = "labels:plays:v1";
const daily = 86_400_000;

const PlaysIndex = Schema.Struct({
  computed: Schema.Int,
  labels: Schema.Record(Schema.String, LabelPlays),
});
type PlaysIndex = typeof PlaysIndex.Type;
const decodeIndex = Schema.decodeUnknownOption(Schema.fromJsonString(PlaysIndex));

export async function readLabelPlays(store: Pick<Store, "get">): Promise<PlaysIndex | null> {
  const raw = await store.get(playsKey);
  const decoded = raw ? decodeIndex(raw) : null;
  return decoded?._tag === "Some" ? decoded.value : null;
}

const lead = (artist: string) => (artist.split(/,\s|\s&\s|\sfeat\.?\s|\sx\s/i)[0] ?? "").trim();
export const releaseKey = (artist: string, album: string) =>
  `${lead(artist).toLowerCase()}\u0000${album.trim().toLowerCase()}`;

export type Tally = Map<string, { plays: number; last: number }>;

export function tally(into: Tally, artist: string, album: string, at: number) {
  if (!album.trim()) {
    return;
  }
  const key = releaseKey(artist, album);
  const row = into.get(key) ?? { plays: 0, last: 0 };
  row.plays += 1;
  row.last = Math.max(row.last, at);
  into.set(key, row);
}

export function labelTotals(
  items: ReadonlyArray<{ readonly label: string; readonly artist: string; readonly album: string }>,
  plays: Tally,
) {
  const releases = new Map<string, Set<string>>();
  for (const item of items) {
    const key = labelKey(item.label);
    const set = releases.get(key) ?? new Set<string>();
    set.add(releaseKey(item.artist, item.album));
    releases.set(key, set);
  }
  const labels: Record<string, typeof LabelPlays.Type> = {};
  for (const [key, set] of releases) {
    let count = 0;
    let last = 0;
    for (const release of set) {
      const row = plays.get(release);
      count += row?.plays ?? 0;
      last = Math.max(last, row?.last ?? 0);
    }
    labels[key] = { plays: count, last: last || null };
  }
  return labels;
}

export async function countLabelPlays(
  store: Store,
  db: D1Database | undefined,
  items: ReadonlyArray<{ readonly label: string; readonly artist: string; readonly album: string }>,
  now: number,
) {
  const previous = await readLabelPlays(store);
  if (previous && previous.computed > now - daily) {
    return;
  }
  const hidden = await Effect.runPromise(listeningVisibility(store));
  const plays: Tally = new Map();
  for (const year of atlasYears) {
    const atlas = await readAtlas(store, year);
    if (!atlas) {
      return;
    }
    const visible = visibleAtlas(atlas, hidden);
    for (const [at, id, ms] of visible.rows) {
      const track = visible.tracks[id];
      if (track && at < liveFrom && countsAsPlay(ms)) {
        tally(plays, track[2], track[3], at);
      }
    }
  }
  if (db) {
    let cursor: typeof ListeningCursor.Type | null = null;
    for (let page = 0; page < 20; page++) {
      const result = await Effect.runPromise(
        readListeningArchive(db, { cursor, hidden, now, since: liveFrom }),
      );
      for (const play of result.recent) {
        tally(plays, play.artist, play.album, play.playedAt);
      }
      if (!result.nextCursor) {
        break;
      }
      const next = Schema.decodeUnknownOption(Schema.fromJsonString(ListeningCursor))(
        result.nextCursor,
      );
      if (next._tag === "None") {
        break;
      }
      cursor = next.value;
    }
  }
  await store.put(
    playsKey,
    JSON.stringify({ computed: now, labels: labelTotals(items, plays) } satisfies PlaysIndex),
  );
}
