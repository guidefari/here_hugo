import { Effect, Schema } from "effect";
import { LikedSnapshot, LikedTrack } from "./liked-metadata";
import type { Store } from "./token-store";

const key = "spotify:likes:v1";
const membershipKey = `${key}:membership`;
const MembershipProgress = Schema.Struct({
  next: Schema.Int,
  after: Schema.NullOr(LikedTrack.fields.trackId),
});
type MembershipProgress = typeof MembershipProgress.Type;
const decodeProgress = Schema.decodeUnknownEffect(Schema.fromJsonString(MembershipProgress));
const decodeSnapshot = Schema.decodeUnknownEffect(Schema.fromJsonString(LikedSnapshot));
const decodeMembership = Schema.decodeUnknownEffect(Schema.Array(Schema.Boolean));

class InvalidLikedMembership extends Schema.TaggedError<InvalidLikedMembership>()(
  "InvalidLikedMembership",
  { message: Schema.String },
) {}

class MembershipProviderFailure extends Schema.TaggedError<MembershipProviderFailure>()(
  "MembershipProviderFailure",
  { cause: Schema.Unknown },
) {}

type MembershipResult =
  | { readonly status: "idle" }
  | {
      readonly status: "checked";
      readonly removed: number;
      readonly checked: number;
      readonly cycleComplete: boolean;
    };

const loadSnapshot = Effect.fn("LikedMembership.loadSnapshot")(function* (store: Store) {
  const raw = yield* Effect.tryPromise(() => store.get(key));
  if (raw === null) {
    return yield* Effect.fail(new InvalidLikedMembership({ message: "Liked snapshot missing" }));
  }
  const snapshot = yield* decodeSnapshot(raw);
  if (new Set(snapshot.tracks.map((track) => track.trackId)).size !== snapshot.tracks.length) {
    return yield* Effect.fail(new InvalidLikedMembership({ message: "Duplicate liked track IDs" }));
  }
  return snapshot;
});

const reconcile = Effect.fn("LikedMembership.reconcile")(function* (
  store: Store,
  now: number,
  read: (trackIds: ReadonlyArray<string>) => Promise<ReadonlyArray<boolean>>,
) {
  const raw = yield* Effect.tryPromise(() => store.get(membershipKey));
  const progress: MembershipProgress =
    raw === null ? { next: 0, after: null } : yield* decodeProgress(raw);
  if (now < progress.next) {
    return { status: "idle" } satisfies MembershipResult;
  }
  const snapshot = yield* loadSnapshot(store);
  const ordered = [...snapshot.tracks].sort((a, b) =>
    a.trackId < b.trackId ? -1 : Number(a.trackId > b.trackId),
  );
  let remaining = ordered.filter(
    (track) => progress.after === null || track.trackId > progress.after,
  );
  if (remaining.length === 0) {
    remaining = ordered;
  }
  const batch = remaining.slice(0, 40);
  const cycleComplete = batch.length === remaining.length;
  let removed = 0;
  if (batch.length > 0) {
    const response = yield* Effect.tryPromise({
      try: () => read(batch.map((track) => track.trackId)),
      catch: (cause) => new MembershipProviderFailure({ cause }),
    });
    const membership = yield* decodeMembership(response);
    if (membership.length !== batch.length) {
      return yield* Effect.fail(
        new InvalidLikedMembership({ message: "Incomplete liked membership response" }),
      );
    }
    const absent = new Map(
      batch
        .filter((_, index) => membership[index] === false)
        .map((track) => [track.trackId, track.savedAt]),
    );
    const latest = yield* loadSnapshot(store);
    const tracks = latest.tracks.filter((track) => absent.get(track.trackId) !== track.savedAt);
    removed = latest.tracks.length - tracks.length;
    if (removed > 0) {
      yield* Effect.tryPromise(() => store.put(key, JSON.stringify({ ...latest, tracks })));
    }
  }
  const after = cycleComplete ? null : (batch.at(-1)?.trackId ?? null);
  yield* Effect.tryPromise(() =>
    store.put(membershipKey, JSON.stringify({ next: now + 900_000, after })),
  );
  return {
    status: "checked",
    removed,
    checked: batch.length,
    cycleComplete,
  } satisfies MembershipResult;
});

export function reconcileLikedMembership(
  store: Store,
  now: number,
  read: (trackIds: ReadonlyArray<string>) => Promise<ReadonlyArray<boolean>>,
): Promise<MembershipResult> {
  return Effect.runPromise(
    reconcile(store, now, read).pipe(
      Effect.catchTag("MembershipProviderFailure", (failure) => Effect.fail(failure.cause)),
    ),
  );
}
