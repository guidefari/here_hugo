import { Schema } from "effect";
import { hiddenListeningTrack, listeningLink } from "./listening";
import type { ListeningVisibility } from "./listening";
import { SavedTrack, savedPageSize } from "./saved-library";
import type { SavedCursor, SavedFilter } from "./saved-library";
import type { Store } from "./token-store";

export const likedPage = Schema.Struct({
  total: Schema.Int,
  offset: Schema.Int,
  next: Schema.NullOr(Schema.String),
  items: Schema.Array(
    Schema.Struct({
      added_at: Schema.String,
      track: Schema.Struct({
        id: SavedTrack.fields.trackId,
        duration_ms: Schema.optionalKey(Schema.NullOr(Schema.Int)),
        external_ids: Schema.optionalKey(
          Schema.NullOr(
            Schema.Struct({
              isrc: Schema.optionalKey(Schema.NullOr(Schema.String)),
            }),
          ),
        ),
        name: Schema.String,
        artists: Schema.NonEmptyArray(Schema.Struct({ name: Schema.String })),
        album: Schema.Struct({
          name: Schema.String,
          id: Schema.optionalKey(Schema.NullOr(SavedTrack.fields.trackId)),
        }),
      }),
    }),
  ),
});
const PrivateSong = Schema.Struct({
  ...SavedTrack.fields,
  albumId: Schema.optionalKey(Schema.NullOr(SavedTrack.fields.trackId)),
  durationMs: Schema.optionalKey(Schema.NullOr(Schema.Int)),
  isrc: Schema.optionalKey(Schema.NullOr(Schema.String)),
});
type Song = typeof PrivateSong.Type;
const snapshot = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      checked: Schema.Int,
      completed: Schema.Int,
      tracks: Schema.Array(PrivateSong),
    }),
  ),
);
const progress = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      total: Schema.Int,
      tracks: Schema.Array(PrivateSong),
    }),
  ),
);
const key = "spotify:likes:v1";
export async function completedLikes(store: Store) {
  const raw = await store.get(key);
  if (!raw) {
    return null;
  }
  const data = snapshot(raw);
  return data.completed && data.tracks.every((track) => track.durationMs !== undefined)
    ? data
    : null;
}
const staging = key + ":scan";
function order(a: Song, b: Song) {
  if (a.savedAt !== b.savedAt) {
    return b.savedAt - a.savedAt;
  }
  if (a.trackId === b.trackId) {
    return 0;
  }
  return a.trackId < b.trackId ? 1 : -1;
}
function songs(page: typeof likedPage.Type, offset: number, total: number) {
  if (
    page.total !== total ||
    page.offset !== offset ||
    page.items.length !== Math.min(50, total - offset) ||
    Boolean(page.next) !== offset + page.items.length < total
  ) {
    throw new Error("Incomplete Spotify library page");
  }
  return page.items.map(({ added_at, track }) =>
    PrivateSong.make({
      trackId: track.id,
      albumId: track.album.id ?? null,
      durationMs: track.duration_ms ?? null,
      isrc: track.external_ids?.isrc ?? null,
      title: track.name,
      artist: track.artists.map((a) => a.name).join(", "),
      album: track.album.name,
      savedAt: Date.parse(added_at),
    }),
  );
}
function sameHead(a: ReadonlyArray<Song>, b: ReadonlyArray<Song>) {
  return a.every((song, i) => song.trackId === b[i]?.trackId && song.savedAt === b[i]?.savedAt);
}
export async function syncLikes(
  store: Store,
  now: number,
  read: (offset: number) => Promise<typeof likedPage.Type>,
  seed: () => Promise<ReadonlyArray<Song>>,
): Promise<"staged" | "published" | "polled" | undefined> {
  const current = await store.get(key);
  const live = current ? snapshot(current) : { checked: 0, completed: 0, tracks: await seed() };
  if (now <= live.checked) {
    return;
  }
  const first = await read(0);
  const head = songs(first, 0, first.total);
  const latest = new Map(live.tracks.slice(0, 100).map((t) => [t.trackId, t.savedAt]));
  const changed = head.some((song) => latest.get(song.trackId) !== song.savedAt);
  let completed = live.completed;
  let tracks = live.tracks;
  if (changed) {
    const merged = new Map(tracks.map((t) => [t.trackId, t]));
    for (const t of head) {
      merged.set(t.trackId, t);
    }
    tracks = [...merged.values()].sort(order);
    await store.put(key, JSON.stringify({ checked: now, completed, tracks }));
    return "polled";
  }
  const raw = await store.get(staging);
  if (
    !completed ||
    now - completed >= 86_400_000 ||
    first.total !== live.tracks.length ||
    raw ||
    live.tracks.some((t) => t.durationMs === undefined)
  ) {
    const pending = raw ? progress(raw) : null;
    const batch =
      pending &&
      pending.total === first.total &&
      pending.tracks.every((t) => t.durationMs !== undefined) &&
      sameHead(head, pending.tracks)
        ? [...pending.tracks]
        : [...head];
    for (let i = 0; i < 15 && batch.length < first.total; i++) {
      const offset = batch.length;
      batch.push(...songs(await read(offset), offset, first.total));
    }
    if (batch.length === first.total) {
      const last = await read(0);
      if (
        new Set(batch.map((t) => t.trackId)).size !== first.total ||
        last.total !== first.total ||
        !sameHead(head, songs(last, 0, first.total))
      ) {
        await store.delete?.(staging);
        throw new Error("Spotify library changed during scan");
      }
      tracks = batch.sort(order);
      completed = now;
    } else {
      await store.put(staging, JSON.stringify({ tracks: batch, total: first.total }), {
        expirationTtl: 21_600,
      });
      return "staged";
    }
  }
  if (completed === now) {
    await store.put(key, JSON.stringify({ checked: now, completed, tracks }));
    await store.delete?.(staging);
    return "published";
  }
  return "polled";
}

export async function liveLikes(
  store: Store,
  filter: typeof SavedFilter.Type,
  cursor: typeof SavedCursor.Type | null,
  hidden: typeof ListeningVisibility.Type,
) {
  const raw = await store.get(key);
  if (!raw) {
    return null;
  }
  const after = cursor?.after;
  const q = filter.q.toLowerCase();
  const items = [];
  let nextCursor = null;
  for (const song of snapshot(raw).tracks) {
    if (
      after &&
      "trackId" in after &&
      (song.savedAt > after.savedAt ||
        (song.savedAt === after.savedAt && song.trackId >= after.trackId))
    ) {
      continue;
    }
    const { trackId, title, artist, album, savedAt } = song;
    if (q && ![song.title, song.artist, song.album].some((s) => s.toLowerCase().includes(q))) {
      continue;
    }
    const item = { title, artist, album, savedAt, url: listeningLink(`spotify:track:${trackId}`) };
    if (hiddenListeningTrack(item, hidden)) {
      continue;
    }
    if (items.length === savedPageSize) {
      return { items, nextCursor, artwork: {} };
    }
    items.push(item);
    nextCursor = JSON.stringify({ ...filter, after: { trackId, savedAt: song.savedAt } });
  }
  return { items, nextCursor: null, artwork: {} };
}
