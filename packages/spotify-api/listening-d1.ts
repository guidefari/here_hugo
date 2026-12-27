import type { D1Database } from "@cloudflare/workers-types";
import { and, asc, desc, eq, gte, lte, or, sql } from "drizzle-orm";
import type { SQLWrapper } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Effect, Schema } from "effect";
import { historySync, listeningPlays as plays } from "./history-schema";
import {
  ListeningHealth,
  ListeningPage,
  ListeningPlay,
  ListeningRank,
  ListeningSummary,
  playThresholdMs,
} from "./listening";
import type { ListeningCursor, ListeningDays, ListeningVisibility } from "./listening";

export class ListeningUnavailable extends Schema.TaggedError<ListeningUnavailable>()(
  "ListeningUnavailable",
  {},
) {}

export const notHiddenTrack = (
  track: { readonly uri?: SQLWrapper; readonly artist: SQLWrapper; readonly album: SQLWrapper },
  hidden: typeof ListeningVisibility.Type,
) => [
  track.uri
    ? sql`(${track.uri}) not in (select value from json_each(${JSON.stringify(hidden.tracks)}))`
    : undefined,
  sql`${track.artist} not in (select value from json_each(${JSON.stringify(hidden.artists)}))`,
  sql`not exists (select 1 from json_each(${JSON.stringify(hidden.albums)})
    where json_extract(value, '$.artist') = ${track.artist}
    and json_extract(value, '$.album') = ${track.album})`,
];

export const counted = sql`(${plays.msPlayed} is null or ${plays.msPlayed} >= ${playThresholdMs})`;

export const notHidden = (hidden: typeof ListeningVisibility.Type) => notHiddenTrack(plays, hidden);

export const leadArtist = sql<string>`substr(${plays.artist}, 1, instr(${plays.artist} || ', ', ', ') - 1)`;
export const albumCount = sql<number>`count(distinct json_array(${leadArtist}, ${plays.album}))`;
export const albumSample = sql<string>`coalesce(min(case when ${plays.uri} like 'spotify:track:%' then ${plays.uri} end), min(${plays.uri}))`;

export function sharedCredit(first: string, last: string) {
  const names = last.split(", ");
  const parts = first.split(", ");
  const end = parts.findIndex((name, index) => name !== names[index]);
  return parts.slice(0, end === -1 ? parts.length : end).join(", ");
}

const Rows = Schema.Tuple([
  Schema.Array(ListeningSummary),
  Schema.Array(ListeningPlay),
  Schema.Array(ListeningRank),
  Schema.Array(Schema.Struct({ ...ListeningRank.fields, detailEnd: Schema.String })),
  Schema.Array(ListeningRank),
  Schema.Array(ListeningHealth),
]);

export function readListening(
  binding: D1Database,
  input: {
    readonly days: typeof ListeningDays.Type;
    readonly cursor: typeof ListeningCursor.Type | null;
    readonly now: number;
    readonly hidden: typeof ListeningVisibility.Type;
  },
) {
  return Effect.tryPromise({
    try: async () => {
      const db = drizzle(binding);
      const until = input.cursor?.until ?? input.now;
      const since = until - Number(input.days) * 86_400_000;
      const owner = db
        .select({ accountId: historySync.accountId })
        .from(historySync)
        .where(eq(historySync.source, "spotify"));
      const scope = and(
        eq(plays.accountId, owner),
        gte(plays.playedAt, since),
        lte(plays.playedAt, until),
        ...notHidden(input.hidden),
      );
      const tallied = and(scope, counted);
      const cursor = input.cursor;
      const recentScope = cursor
        ? and(
            scope,
            or(
              sql`${plays.playedAt} < ${cursor.at}`,
              and(eq(plays.playedAt, cursor.at), sql`${plays.uri} < ${cursor.uri}`),
            ),
          )
        : scope;
      const count = sql<number>`count(*)`;
      const raw: unknown = await db.batch([
        db
          .select({
            plays: count,
            tracks: sql<number>`count(distinct ${plays.uri})`,
            artists: sql<number>`count(distinct ${plays.artist})`,
            albums: albumCount,
            firstAt: sql<number | null>`min(${plays.playedAt})`,
          })
          .from(plays)
          .where(tallied),
        db
          .select({
            playedAt: plays.playedAt,
            uri: plays.uri,
            title: plays.title,
            artist: plays.artist,
            album: plays.album,
          })
          .from(plays)
          .where(recentScope)
          .orderBy(desc(plays.playedAt), desc(plays.uri))
          .limit(31),
        db
          .select({
            title: plays.artist,
            detail: sql<string>`''`,
            uri: sql<null>`null`,
            sample: sql<string>`min(${plays.uri})`,
            plays: count,
          })
          .from(plays)
          .where(tallied)
          .groupBy(plays.artist)
          .orderBy(desc(count), asc(plays.artist))
          .limit(10),
        db
          .select({
            title: plays.album,
            detail: sql<string>`min(${plays.artist})`.as("credit_start"),
            detailEnd: sql<string>`max(${plays.artist})`.as("credit_end"),
            uri: sql<null>`null`,
            sample: albumSample.as("album_sample"),
            plays: count,
          })
          .from(plays)
          .where(tallied)
          .groupBy(leadArtist, plays.album)
          .orderBy(desc(count), asc(plays.album), asc(leadArtist))
          .limit(10),
        db
          .select({
            title: sql<string>`min(${plays.title})`,
            detail: sql<string>`min(${plays.artist})`,
            uri: plays.uri,
            sample: sql<string>`min(${plays.uri})`,
            plays: count,
          })
          .from(plays)
          .where(tallied)
          .groupBy(plays.uri)
          .orderBy(desc(count), asc(plays.uri))
          .limit(10),
        db
          .select({
            lastSuccessAt: historySync.lastSuccessAt,
            coverageWarningAt: historySync.coverageWarningAt,
          })
          .from(historySync)
          .where(eq(historySync.source, "spotify"))
          .limit(1),
      ]);
      const [summaries, rows, artists, albums, tracks, health] =
        Schema.decodeUnknownSync(Rows)(raw);
      const recent = rows.slice(0, 30);
      const last = recent.at(-1);
      return ListeningPage.make({
        days: input.days,
        until,
        summary: summaries[0] ?? { plays: 0, tracks: 0, artists: 0, albums: 0, firstAt: null },
        recent,
        nextCursor:
          rows.length > 30 && last
            ? JSON.stringify({ at: last.playedAt, uri: last.uri, until })
            : null,
        artists,
        albums: albums.map(({ detailEnd, ...album }) => ({
          ...album,
          detail: sharedCredit(album.detail, detailEnd),
        })),
        tracks,
        health: health[0] ?? { lastSuccessAt: null, coverageWarningAt: null },
        artwork: {},
      });
    },
    catch: () => new ListeningUnavailable(),
  });
}
