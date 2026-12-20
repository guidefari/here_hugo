import { Schema } from "effect";
import { LikedSnapshot, LikedTrack, reuseLikedMetadata } from "./liked-metadata";
import type { likedPage } from "./liked-songs";
import { SavedTrack } from "./saved-library";
import type { Store } from "./token-store";

const key = "spotify:likes:v1";
const discoveryKey = key + ":discovery";
const NonNegativeInt = Schema.Int.pipe(Schema.check(Schema.isGreaterThanOrEqualTo(0)));
const Anchor = Schema.Struct({
  trackId: SavedTrack.fields.trackId,
  savedAt: SavedTrack.fields.savedAt,
});
const Discovery = Schema.Struct({
  anchors: Schema.Array(Anchor),
  highWaterSavedAt: Schema.Int,
  head: Schema.String,
  offset: NonNegativeInt,
  total: NonNegativeInt,
});
type Discovery = typeof Discovery.Type;
const parseSnapshot = Schema.decodeUnknownSync(Schema.fromJsonString(LikedSnapshot));
const parseDiscovery = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.NullOr(Discovery)));
const parseTrack = Schema.decodeUnknownSync(LikedTrack);
const parseSeed = Schema.decodeUnknownSync(Schema.Array(LikedTrack));
const Page = Schema.Struct({
  total: NonNegativeInt,
  offset: NonNegativeInt,
  next: Schema.NullOr(Schema.String),
  items: Schema.Array(
    Schema.Struct({
      added_at: Schema.String,
      track: Schema.Struct({
        id: SavedTrack.fields.trackId,
        name: Schema.String,
        artists: Schema.NonEmptyArray(Schema.Struct({ name: Schema.String })),
        album: Schema.Struct({
          name: Schema.String,
          id: Schema.optionalKey(Schema.NullOr(SavedTrack.fields.trackId)),
        }),
        duration_ms: Schema.optionalKey(Schema.NullOr(Schema.Int)),
        external_ids: Schema.optionalKey(
          Schema.NullOr(Schema.Struct({ isrc: Schema.optionalKey(Schema.NullOr(Schema.String)) })),
        ),
      }),
    }),
  ),
});
const parsePage = Schema.decodeUnknownSync(Page);
type MutableLikedTrack = { -readonly [Key in keyof LikedTrack]: LikedTrack[Key] };

function songs(input: typeof likedPage.Type, offset: number, total?: number) {
  const page = parsePage(input);
  if (
    (total !== undefined && page.total !== total) ||
    page.offset !== offset ||
    offset > page.total ||
    page.items.length !== Math.min(50, page.total - offset) ||
    Boolean(page.next) !== offset + page.items.length < page.total
  ) {
    throw new Error("Incomplete Spotify library page");
  }
  if (new Set(page.items.map((item) => item.track.id)).size !== page.items.length) {
    throw new Error("Duplicate Spotify library page IDs");
  }
  return {
    total: page.total,
    tracks: page.items.map(({ added_at, track }) => {
      const song: MutableLikedTrack = {
        trackId: track.id,
        savedAt: Date.parse(added_at),
        title: track.name,
        artist: track.artists.map((artist) => artist.name).join(", "),
        album: track.album.name,
      };
      if (track.album.id !== undefined) {
        song.albumId = track.album.id;
      }
      if (track.duration_ms !== undefined) {
        song.durationMs = track.duration_ms;
      }
      if (track.external_ids === null) {
        song.isrc = null;
      }
      if (track.external_ids?.isrc !== undefined) {
        song.isrc = track.external_ids.isrc;
      }
      return parseTrack(song);
    }),
  };
}

function order(a: LikedTrack, b: LikedTrack) {
  return b.savedAt - a.savedAt || b.trackId.localeCompare(a.trackId);
}

export async function syncLikes(
  store: Store,
  now: number,
  read: (offset: number) => Promise<typeof likedPage.Type>,
  seed: () => Promise<ReadonlyArray<typeof SavedTrack.Type>>,
): Promise<"polled" | "staged" | undefined> {
  const raw = await store.get(key);
  const live = raw
    ? parseSnapshot(raw)
    : { checked: 0, completed: 0, tracks: parseSeed(await seed()) };
  if (now <= live.checked) {
    return;
  }
  const saved = await store.get(discoveryKey);
  const pending = saved ? parseDiscovery(saved) : null;
  const head = songs(await read(0), 0);
  const fingerprint = JSON.stringify(head.tracks.map(({ trackId, savedAt }) => [trackId, savedAt]));
  const anchors =
    pending?.anchors ??
    [...live.tracks]
      .sort(order)
      .slice(0, 50)
      .map(({ trackId, savedAt }) => ({ trackId, savedAt }));
  const boundary = new Map(
    (pending?.anchors ?? live.tracks).map((track) => [track.trackId, track.savedAt]),
  );
  const highWaterSavedAt = pending?.highWaterSavedAt ?? anchors[0]?.savedAt ?? -1;
  let state: Discovery = {
    anchors,
    highWaterSavedAt,
    head: fingerprint,
    offset: head.tracks.length,
    total: head.total,
  };
  if (pending?.head === fingerprint && pending.total === head.total) {
    state = pending;
  }
  const merged = new Map(live.tracks.map((track) => [track.trackId, track]));
  const known = new Map(live.tracks.map((track) => [track.trackId, track.savedAt]));
  const anchored = (tracks: ReadonlyArray<LikedTrack>) =>
    tracks.some(
      (track) =>
        boundary.get(track.trackId) === track.savedAt ||
        (track.savedAt < highWaterSavedAt && known.get(track.trackId) === track.savedAt),
    );
  const persist = async (tracks: ReadonlyArray<LikedTrack>, done: boolean) => {
    const recovered = reuseLikedMetadata({ checked: now, completed: live.completed, tracks }, [
      live.tracks,
    ]);
    for (const track of recovered.tracks) {
      merged.set(track.trackId, track);
    }
    await store.put(
      key,
      JSON.stringify({
        checked: now,
        completed: live.completed,
        tracks: [...merged.values()].sort(order),
      }),
    );
    await store.put(discoveryKey, JSON.stringify(done ? null : state));
  };
  let done = anchored(head.tracks) || state.offset >= state.total;
  await persist(head.tracks, done);
  for (let i = 0; i < 2 && !done; i++) {
    const page = songs(await read(state.offset), state.offset, state.total);
    state = {
      anchors: state.anchors,
      highWaterSavedAt: state.highWaterSavedAt,
      head: state.head,
      offset: state.offset + page.tracks.length,
      total: state.total,
    };
    done = anchored(page.tracks) || state.offset >= state.total;
    await persist(page.tracks, done);
  }
  return done ? "polled" : "staged";
}
