import { Context, Effect, Option, Schema } from "effect";

const lateSyncMs = 86_400_000;
const Timestamp = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
export const HistoryPlay = Schema.Struct({
  playedAt: Schema.String.check(Schema.makeFilter((value) => Number.isFinite(Date.parse(value)))),
  uri: Schema.String.check(Schema.isPattern(/^spotify:track:[a-zA-Z0-9]{22}$/)),
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
});
export const HistoryBatch = Schema.Struct({
  accountId: Schema.NonEmptyString,
  plays: Schema.Array(HistoryPlay).check(Schema.isMaxLength(1000)),
});
export const HistoryLease = Schema.Struct({
  id: Schema.NonEmptyString,
  accountId: Schema.NullOr(Schema.String),
  checkpointAt: Schema.NullOr(Timestamp),
  lastSuccessAt: Schema.NullOr(Timestamp),
});
export class HistoryFailure extends Schema.TaggedError<HistoryFailure>()("HistoryFailure", {
  kind: Schema.Literals(["consent-required", "provider", "storage", "account-mismatch", "timeout"]),
}) {}

export class HistorySource extends Context.Service<
  HistorySource,
  { readonly read: (after?: number) => Effect.Effect<typeof HistoryBatch.Type, HistoryFailure> }
>()("music/HistorySource") {}

export class HistoryStore extends Context.Service<
  HistoryStore,
  {
    readonly acquire: (
      id: string,
      now: number,
    ) => Effect.Effect<Option.Option<typeof HistoryLease.Type>, HistoryFailure>;
    readonly commit: (
      lease: typeof HistoryLease.Type,
      batch: typeof HistoryBatch.Type,
      now: number,
    ) => Effect.Effect<boolean, HistoryFailure>;
    readonly failed: (
      lease: typeof HistoryLease.Type,
      failure: HistoryFailure,
      now: number,
    ) => Effect.Effect<void, HistoryFailure>;
  }
>()("music/HistoryStore") {}

export const collectHistory = Effect.fn("History.collect")(function* (run: {
  readonly id: string;
  readonly now: () => number;
}) {
  const store = yield* HistoryStore;
  const source = yield* HistorySource;
  const acquired = yield* store.acquire(run.id, run.now());
  if (Option.isNone(acquired)) {
    return { status: "busy" } satisfies { status: "busy" };
  }
  const lease = acquired.value;
  const work = Effect.gen(function* () {
    const after =
      lease.checkpointAt === null ? undefined : Math.max(0, lease.checkpointAt - lateSyncMs);
    const batch = yield* source.read(after).pipe(
      Effect.timeout("45 seconds"),
      Effect.catchTag("TimeoutError", () => Effect.fail(new HistoryFailure({ kind: "timeout" }))),
    );
    if (lease.accountId !== null && lease.accountId !== batch.accountId) {
      return yield* Effect.fail(new HistoryFailure({ kind: "account-mismatch" }));
    }
    const now = run.now();
    if (batch.plays.some((play) => Date.parse(play.playedAt) > now + 60_000)) {
      return yield* Effect.fail(new HistoryFailure({ kind: "provider" }));
    }
    const committed = yield* store.commit(lease, batch, now);
    if (!committed) {
      return yield* Effect.fail(new HistoryFailure({ kind: "storage" }));
    }
    return { status: "collected", received: batch.plays.length } satisfies {
      status: "collected";
      received: number;
    };
  });
  return yield* work.pipe(
    Effect.catchTag("HistoryFailure", (failure) =>
      store.failed(lease, failure, run.now()).pipe(Effect.andThen(Effect.fail(failure))),
    ),
  );
});
