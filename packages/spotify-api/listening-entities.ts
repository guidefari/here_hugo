import type { D1Database } from "@cloudflare/workers-types";
import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Effect, Schema } from "effect";
import { historySync, listeningPlays as plays } from "./history-schema";
import {
  albumCount,
  albumSample,
  counted,
  leadArtist,
  ListeningUnavailable,
  notHidden,
  sharedCredit,
} from "./listening-d1";
import { EntityPage, ListeningRank, entityPageSize } from "./listening";
import type { EntityCursor, EntityKind, ListeningVisibility } from "./listening";

const Row = Schema.Struct({
  ...ListeningRank.fields,
  key: Schema.String,
  detailEnd: Schema.String,
});
const Rows = Schema.Tuple([
  Schema.Array(Schema.Struct({ plays: Schema.Int, total: Schema.Int })),
  Schema.Array(Row),
  Schema.Array(Schema.Struct({ earliest: Schema.NullOr(Schema.Int) })),
]);

export function readEntities(
  binding: D1Database,
  input: {
    readonly kind: typeof EntityKind.Type;
    readonly month: string;
    readonly from: number;
    readonly to: number;
    readonly now: number;
    readonly cursor: typeof EntityCursor.Type | null;
    readonly hidden: typeof ListeningVisibility.Type;
  },
) {
  return Effect.tryPromise({
    try: async () => {
      const db = drizzle(binding);
      const until = input.cursor?.until ?? Math.min(input.now, input.to - 1);
      const owner = db
        .select({ accountId: historySync.accountId })
        .from(historySync)
        .where(eq(historySync.source, "spotify"));
      const visible = [eq(plays.accountId, owner), counted, ...notHidden(input.hidden)];
      const scope = and(...visible, gte(plays.playedAt, input.from), lte(plays.playedAt, until));
      const count = sql<number>`count(*)`;
      const grouped = {
        artists: { key: () => sql<string>`min(${plays.artist})`, by: [plays.artist] },
        albums: {
          key: () => sql<string>`json_array(${leadArtist}, ${plays.album})`,
          by: [leadArtist, plays.album],
        },
        tracks: { key: () => sql<string>`min(${plays.uri})`, by: [plays.uri] },
      }[input.kind];
      const fields = {
        artists: {
          title: sql<string>`min(${plays.artist})`,
          detail: sql<string>`''`,
          uri: sql<null>`null`,
        },
        albums: {
          title: sql<string>`min(${plays.album})`,
          detail: sql<string>`min(${plays.artist})`,
          uri: sql<null>`null`,
        },
        tracks: {
          title: sql<string>`min(${plays.title})`,
          detail: sql<string>`min(${plays.artist})`,
          uri: sql<string>`min(${plays.uri})`,
        },
      }[input.kind];
      const distinct = {
        artists: sql<number>`count(distinct ${plays.artist})`,
        albums: albumCount,
        tracks: sql<number>`count(distinct ${plays.uri})`,
      }[input.kind];
      const cursor = input.cursor;
      const raw: unknown = await db.batch([
        db
          .select({
            plays: count,
            total: distinct,
          })
          .from(plays)
          .where(scope),
        db
          .select({
            title: fields.title.as("entity_title"),
            detail: fields.detail.as("entity_detail"),
            detailEnd: sql<string>`max(${plays.artist})`.as("entity_detail_end"),
            uri: fields.uri.as("entity_uri"),
            sample: (input.kind === "albums" ? albumSample : sql<string>`min(${plays.uri})`).as(
              "entity_sample",
            ),
            plays: count,
            key: grouped.key().as("group_key"),
          })
          .from(plays)
          .where(scope)
          .groupBy(...grouped.by)
          .having(
            cursor
              ? sql`(count(*) < ${cursor.plays} or (count(*) = ${cursor.plays} and ${grouped.key()} > ${cursor.key}))`
              : undefined,
          )
          .orderBy(desc(count), asc(grouped.key()))
          .limit(entityPageSize + 1),
        db
          .select({ earliest: sql<number | null>`min(${plays.playedAt})` })
          .from(plays)
          .where(and(...visible)),
      ]);
      const [totals, rows, earliest] = Schema.decodeUnknownSync(Rows)(raw);
      const shown = rows.slice(0, entityPageSize);
      const last = shown.at(-1);
      return EntityPage.make({
        kind: input.kind,
        month: input.month,
        plays: totals[0]?.plays ?? 0,
        total: totals[0]?.total ?? 0,
        items: shown.map((row) => ({
          title: row.title,
          detail: input.kind === "albums" ? sharedCredit(row.detail, row.detailEnd) : row.detail,
          uri: row.uri,
          sample: row.sample,
          plays: row.plays,
        })),
        nextCursor:
          rows.length > entityPageSize && last
            ? JSON.stringify({ plays: last.plays, key: last.key, until })
            : null,
        earliest: earliest[0]?.earliest ?? null,
        artwork: {},
      });
    },
    catch: () => new ListeningUnavailable(),
  });
}
