import { Context, Effect, Layer, Schema, Semaphore } from "effect";
import { BandcampTrack, BandcampTrackId } from "../../../packages/spotify-api/bandcamp";

const Milliseconds = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
export const Listened = Schema.Struct({
  id: Schema.String.check(Schema.isUUID()),
  trackId: BandcampTrackId,
  startedAt: Milliseconds,
  durationMs: Milliseconds,
  listenedMs: Milliseconds,
});
export type Listened = typeof Listened.Type;

const Pending = Schema.Struct({ ...Listened.fields, track: Schema.NullOr(BandcampTrack) });
export type Pending = typeof Pending.Type;

export const Saved = Schema.Struct({
  phase: Schema.Literals(["new", "connected", "signed-out"]),
  enabled: Schema.Boolean,
  tested: Schema.Boolean,
  credential: Schema.NullOr(Schema.Struct({ refreshToken: Schema.NonEmptyString })),
  outbox: Schema.Array(Pending),
  refused: Milliseconds,
});
export type Saved = typeof Saved.Type;

export const Live = Schema.Struct({
  listen: Schema.NullOr(Schema.Struct({ ...Pending.fields, playing: Schema.Boolean })),
  shown: Schema.NullOr(
    Schema.Struct({
      id: Schema.String,
      startedAt: Milliseconds,
      since: Milliseconds,
      sentAt: Milliseconds,
      stoppingAt: Schema.NullOr(Milliseconds),
    }),
  ),
  access: Schema.NullOr(Schema.Struct({ token: Schema.String, expiresAt: Milliseconds })),
  skipped: Schema.Array(Schema.String),
  sent: Schema.Record(Schema.String, Milliseconds),
  tracks: Schema.Record(Schema.String, BandcampTrack),
});
export type Live = typeof Live.Type;

export const freshSaved: Saved = {
  phase: "new",
  enabled: true,
  tested: false,
  credential: null,
  outbox: [],
  refused: 0,
};
export const freshLive: Live = {
  listen: null,
  shown: null,
  access: null,
  skipped: [],
  sent: {},
  tracks: {},
};

export class StorageFailed extends Schema.TaggedError<StorageFailed>()("StorageFailed", {
  operation: Schema.Literals(["read", "write"]),
}) {}

export type Area = Pick<chrome.storage.StorageArea, "get" | "set">;

interface Store<A> {
  readonly read: Effect.Effect<A, StorageFailed>;
  readonly update: (change: (value: A) => A) => Effect.Effect<A, StorageFailed>;
}

const makeStore = <A, I>(schema: Schema.Codec<A, I>, fresh: A, area: Area, key: string) =>
  Effect.gen(function* () {
    const lock = yield* Semaphore.make(1);
    const read = Effect.tryPromise({
      try: async () => (await area.get(key))[key],
      catch: () => new StorageFailed({ operation: "read" }),
    }).pipe(
      Effect.flatMap((raw) =>
        raw === undefined
          ? Effect.succeed(fresh)
          : Schema.decodeUnknownEffect(schema)(raw).pipe(
              Effect.mapError(() => new StorageFailed({ operation: "read" })),
            ),
      ),
    );
    const update = (change: (value: A) => A) =>
      Effect.gen(function* () {
        const next = change(yield* read);
        const encoded = yield* Schema.encodeEffect(schema)(next).pipe(
          Effect.mapError(() => new StorageFailed({ operation: "write" })),
        );
        yield* Effect.tryPromise({
          try: () => area.set({ [key]: encoded }),
          catch: () => new StorageFailed({ operation: "write" }),
        });
        return next;
      }).pipe(lock.withPermits(1), Effect.uninterruptible);
    return { read, update } satisfies Store<A>;
  });

export class SavedStore extends Context.Service<SavedStore, Store<Saved>>()("bandcamp/SavedStore") {
  static readonly layer = (area: Area) =>
    Layer.effect(SavedStore, makeStore(Saved, freshSaved, area, "saved"));
}
export class LiveStore extends Context.Service<LiveStore, Store<Live>>()("bandcamp/LiveStore") {
  static readonly layer = (area: Area) =>
    Layer.effect(LiveStore, makeStore(Live, freshLive, area, "live"));
}
