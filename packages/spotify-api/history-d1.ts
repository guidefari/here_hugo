import type { D1Database } from "@cloudflare/workers-types";
import { and, eq, lte, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Effect, Layer, Option, Schema } from "effect";
import { HistoryFailure, HistoryLease, HistoryStore } from "./history";
import { historySync, listeningPlays } from "./history-schema";

const storage = <A>(work: () => Promise<A>) =>
  Effect.tryPromise({ try: work, catch: () => new HistoryFailure({ kind: "storage" }) });
const CommitResult = Schema.Tuple([
  Schema.Unknown,
  Schema.Array(Schema.Struct({ source: Schema.Literal("spotify") })),
]);

export function historyStore(binding: D1Database) {
  const db = drizzle(binding);
  return Layer.succeed(
    HistoryStore,
    HistoryStore.of({
      acquire: (id, now) =>
        storage(async () => {
          await db.insert(historySync).values({ source: "spotify" }).onConflictDoNothing();
          const [lease] = await db
            .update(historySync)
            .set({ leaseId: id, leaseUntil: now + 120_000, startedAt: now })
            .where(and(eq(historySync.source, "spotify"), lte(historySync.leaseUntil, now)))
            .returning({
              id: historySync.leaseId,
              accountId: historySync.accountId,
              checkpointAt: historySync.checkpointAt,
              lastSuccessAt: historySync.lastSuccessAt,
            });
          return lease ? Option.some(Schema.decodeUnknownSync(HistoryLease)(lease)) : Option.none();
        }),
      commit: (lease, batch, now) =>
        storage(async () => {
          const checkpoint = Math.max(
            lease.checkpointAt ?? 0,
            ...batch.plays.map((p) => Date.parse(p.playedAt)),
          );
          const interrupted =
            lease.lastSuccessAt !== null &&
            now - lease.lastSuccessAt > 900_000 &&
            batch.plays.length >= 50 &&
            batch.plays.every((p) => Date.parse(p.playedAt) > (lease.checkpointAt ?? 0));
          const update = db
            .update(historySync)
            .set({
              accountId: batch.accountId,
              checkpointAt: sql`max(coalesce(${historySync.checkpointAt}, 0), ${checkpoint})`,
              lastSuccessAt: now,
              failureKind: null,
              leaseId: null,
              leaseUntil: 0,
              coverageWarningAt: interrupted ? now : sql`${historySync.coverageWarningAt}`,
            })
            .where(
              and(
                eq(historySync.source, "spotify"),
                eq(historySync.leaseId, lease.id),
                sql`${historySync.leaseUntil} > ${now}`,
              ),
            )
            .returning({ source: historySync.source });
          const rows = batch.plays.map((p) => ({ ...p, playedAt: Date.parse(p.playedAt) }));
          const selected = db
            .select({
              accountId: sql<string>`${batch.accountId}`.as("account_id"),
              playedAt: sql<number>`json_extract(value, '$.playedAt')`.as("played_at"),
              uri: sql<string>`json_extract(value, '$.uri')`.as("uri"),
              title: sql<string>`json_extract(value, '$.title')`.as("title"),
              artist: sql<string>`json_extract(value, '$.artist')`.as("artist"),
              album: sql<string>`json_extract(value, '$.album')`.as("album"),
              collectedAt: sql<number>`${now}`.as("collected_at"),
              msPlayed: sql<null>`null`.as("ms_played"),
            })
            .from(sql`json_each(${JSON.stringify(rows)})`)
            .where(
              sql`exists (select 1 from ${historySync} where ${historySync.source} = 'spotify'
          and ${historySync.leaseId} = ${lease.id} and ${historySync.leaseUntil} > ${now})`,
            );
          const insert = db.insert(listeningPlays).select(selected).onConflictDoNothing();
          const results: unknown = await db.batch([insert, update]);
          const [, committed] = Schema.decodeUnknownSync(CommitResult)(results);
          return committed.length === 1;
        }),
      failed: (lease, failure, now) =>
        storage(async () => {
          await db
            .update(historySync)
            .set({
              lastFailureAt: now,
              failureKind: failure.kind,
              leaseId: null,
              leaseUntil: 0,
            })
            .where(and(eq(historySync.source, "spotify"), eq(historySync.leaseId, lease.id)));
        }),
    }),
  );
}
