import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Option, Schema } from "effect";
import { LikedSnapshot } from "../../../packages/spotify-api/liked-metadata";
import { readPlayedAlbums } from "../../../packages/spotify-api/played-albums-d1";
import { Catalogue } from "../src/playlists";
import { isCoverSource } from "../shared/cover-source";
import { archiveCover } from "./covers";
import type { CoverBucket, CoverUpstream } from "./covers";
import type { Store } from "./poll";
import { labelItems } from "./record-labels";

export const backfillLimits = { fetched: 8, checked: 80, together: 4, runMs: 15_000 };
const restMs = 7 * 86_400_000;
const pauseMs = 3_600_000;
const minimumPlays = 5;
const queueKey = "backfill/queue.json";
const stateKey = "backfill/state.json";

const Queue = Schema.Array(Schema.String);
const State = Schema.Struct({
  builtAt: Schema.Int,
  total: Schema.Int,
  next: Schema.Int,
  stored: Schema.Int,
  missing: Schema.Int,
  failed: Schema.Int,
  pausedUntil: Schema.Int,
  finishedAt: Schema.NullOr(Schema.Int),
});
type State = typeof State.Type;
const decodeState = Schema.decodeUnknownOption(Schema.fromJsonString(State));
const decodeQueue = Schema.decodeUnknownSync(Schema.fromJsonString(Queue));
const decodeLikes = Schema.decodeUnknownOption(Schema.fromJsonString(LikedSnapshot));
const decodeCatalogue = Schema.decodeUnknownOption(Schema.fromJsonString(Catalogue));

const write = (bucket: CoverBucket, key: string, value: State | ReadonlyArray<string>) =>
  bucket.put(key, JSON.stringify(value), { httpMetadata: { contentType: "application/json" } });

async function wantedCovers(store: Store, db: D1Database | undefined) {
  const likes = decodeLikes(await store.get("spotify:likes:v1"));
  if (Option.isNone(likes) || likes.value.completed <= 0) {
    return null;
  }
  const labels = await labelItems(store, db);
  const catalogue = decodeCatalogue(await store.get("catalogue:public"));
  const played = db ? await Effect.runPromise(readPlayedAlbums(db, minimumPlays)) : [];
  const images = [
    ...(labels?.items ?? []).map(({ image }) => image),
    ...(Option.isSome(catalogue) ? catalogue.value.playlists : []).map(({ artwork }) => artwork),
  ];
  return [
    ...new Set([
      ...likes.value.tracks.flatMap(({ albumId }) => (albumId ? [`spotify:album:${albumId}`] : [])),
      ...images.flatMap((image) => (image && isCoverSource(image) ? [image] : [])),
      ...played,
    ]),
  ];
}

const targetOf = (item: string) => {
  const [, kind, id = ""] = /^spotify:(album|track):([a-zA-Z0-9]{22})$/.exec(item) ?? [];
  return kind
    ? { kind: kind === "album" ? ("album" as const) : ("track" as const), id }
    : { kind: "image" as const, source: item };
};

export async function backfillCovers(
  store: Store,
  db: D1Database | undefined,
  bucket: CoverBucket,
  upstream: CoverUpstream,
  now: number,
  clock = Date.now,
) {
  const saved = decodeState(await (await bucket.get(stateKey))?.text());
  const state = Option.getOrNull(saved);
  if (state && (state.pausedUntil > now || (state.finishedAt ?? 0) > now - restMs)) {
    return state;
  }
  if (!state || state.finishedAt !== null) {
    const wanted = await wantedCovers(store, db);
    if (!wanted) {
      return null;
    }
    const fresh: State = {
      builtAt: now,
      total: wanted.length,
      next: 0,
      stored: 0,
      missing: 0,
      failed: 0,
      pausedUntil: 0,
      finishedAt: null,
    };
    await write(bucket, queueKey, wanted);
    await write(bucket, stateKey, fresh);
    return fresh;
  }
  const queue = decodeQueue(await (await bucket.get(queueKey))?.text());
  const counts = { kept: 0, stored: 0, missing: 0, failed: 0 };
  const deadline = clock() + backfillLimits.runMs;
  let next = state.next;
  let stalled = false;
  while (
    !stalled &&
    next < queue.length &&
    next - state.next < backfillLimits.checked &&
    counts.stored + counts.missing + counts.failed < backfillLimits.fetched &&
    clock() < deadline
  ) {
    const batch = queue.slice(next, next + backfillLimits.together);
    const results = await Promise.all(
      batch.map((item) => archiveCover(targetOf(item), bucket, upstream)),
    );
    for (const result of results) {
      counts[result] += 1;
    }
    next += batch.length;
    stalled = results.every((result) => result === "failed");
  }
  const after: State = {
    ...state,
    next,
    stored: state.stored + counts.stored,
    missing: state.missing + counts.missing,
    failed: state.failed + counts.failed,
    pausedUntil: stalled ? now + pauseMs : 0,
    finishedAt: next >= queue.length ? now : null,
  };
  await write(bucket, stateKey, after);
  return after;
}
