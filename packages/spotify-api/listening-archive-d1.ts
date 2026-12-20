import type { D1Database } from "@cloudflare/workers-types";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Effect, Schema } from "effect";
import { historySync, listeningPlays as plays } from "./history-schema";
import { ListeningUnavailable, notHidden } from "./listening-d1";
import { ListeningArchivePage, ListeningHealth, ListeningPlay } from "./listening";
import type { ListeningCursor, ListeningVisibility } from "./listening";

const Rows = Schema.Tuple([Schema.Array(ListeningPlay), Schema.Array(ListeningHealth)]);

export function readListeningArchive(
  binding: D1Database,
  input: {
    readonly cursor: typeof ListeningCursor.Type | null;
    readonly now: number;
    readonly hidden: typeof ListeningVisibility.Type;
    readonly since?: number;
    readonly limit?: number;
  },
) {
  return Effect.tryPromise({
    try: async () => {
      const db = drizzle(binding);
      const { cursor, hidden, now } = input;
      const pageSize = input.limit ?? (input.since === undefined ? 30 : 1000);
      const until = cursor?.until ?? now;
      const owner = db
        .select({ accountId: historySync.accountId })
        .from(historySync)
        .where(eq(historySync.source, "spotify"));
      const raw = await db.batch([
        db
          .select({
            playedAt: plays.playedAt,
            uri: plays.uri,
            title: plays.title,
            artist: plays.artist,
            album: plays.album,
          })
          .from(plays)
          .where(
            and(
              eq(plays.accountId, owner),
              lte(plays.playedAt, until),
              input.since === undefined ? undefined : gte(plays.playedAt, input.since),
              ...notHidden(hidden),
              cursor
                ? sql`(${plays.playedAt}, ${plays.uri}) < (${cursor.at}, ${cursor.uri})`
                : undefined,
            ),
          )
          .orderBy(desc(plays.playedAt), desc(plays.uri))
          .limit(pageSize + 1),
        db
          .select({
            lastSuccessAt: historySync.lastSuccessAt,
            coverageWarningAt: historySync.coverageWarningAt,
          })
          .from(historySync)
          .where(eq(historySync.source, "spotify")),
      ]);
      const [rows, health] = Schema.decodeUnknownSync(Rows)(raw);
      const recent = rows.slice(0, pageSize);
      const last = recent.at(-1);
      return ListeningArchivePage.make({
        until,
        recent,
        nextCursor:
          rows.length > pageSize && last
            ? JSON.stringify({ at: last.playedAt, uri: last.uri, until })
            : null,
        health: health[0] ?? { lastSuccessAt: null, coverageWarningAt: null },
        artwork: {},
      });
    },
    catch: () => new ListeningUnavailable(),
  });
}
