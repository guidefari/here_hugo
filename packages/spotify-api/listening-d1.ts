import type { D1Database } from "@cloudflare/workers-types";
import { and, asc, desc, eq, gte, lte, or, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { Effect, Schema } from "effect";
import { historySync, listeningPlays as plays } from "./history-schema";
import {
  ListeningHealth,
  ListeningPage,
  ListeningPlay,
  ListeningRank,
  ListeningSummary,
  playThresholdMs,
  albumListen,
  liveFrom,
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

export const creditedArtist = (commaNames: ReadonlyArray<string>) =>
  sql<string>`case when ${plays.playedAt} >= ${liveFrom} and ${plays.uri} like 'spotify:track:%' and instr(${plays.artist}, ', ') > 0
    then coalesce((select value from json_each(${JSON.stringify(commaNames)})
      where instr(${plays.artist} || ', ', value || ', ') = 1 order by length(value) desc limit 1), ${leadArtist})
    else ${plays.artist} end`;

export const notRemoved = (artist: SQL, hidden: typeof ListeningVisibility.Type) =>
  sql`${artist} not in (select value from json_each(${JSON.stringify(hidden.artists)}))`;

export function albumListens(db: DrizzleD1Database, where: SQL | undefined) {
  const album = [leadArtist, plays.album];
  const partition = sql.join(album, sql`, `);
  const marked = db
    .select({
      lead: sql<string>`${leadArtist}`.as("marked_lead"),
      album: sql<string>`${plays.album}`.as("marked_album"),
      uri: sql<string>`${plays.uri}`.as("marked_uri"),
      at: sql<number>`${plays.playedAt}`.as("marked_at"),
      fresh:
        sql<number>`coalesce(${plays.playedAt} - lag(${plays.playedAt}) over (partition by ${partition} order by ${plays.playedAt}) > ${albumListen.gapMs}, 1)`.as(
          "marked_fresh",
        ),
    })
    .from(plays)
    .where(where)
    .as("marked");
  const numbered = db
    .select({
      lead: marked.lead,
      album: marked.album,
      uri: marked.uri,
      sitting:
        sql<number>`sum(${marked.fresh}) over (partition by ${marked.lead}, ${marked.album} order by ${marked.at} rows unbounded preceding)`.as(
          "sitting",
        ),
    })
    .from(marked)
    .as("numbered");
  const sittings = db
    .select({ lead: numbered.lead, album: numbered.album })
    .from(numbered)
    .groupBy(numbered.lead, numbered.album, numbered.sitting)
    .having(sql`count(distinct ${numbered.uri}) >= ${albumListen.songs}`)
    .as("sittings");
  const totals = db
    .select({
      lead: sql<string>`${sittings.lead}`.as("listen_lead"),
      album: sql<string>`${sittings.album}`.as("listen_album"),
      count: sql<number>`count(*)`.as("listen_count"),
    })
    .from(sittings)
    .groupBy(sittings.lead, sittings.album)
    .as("listens");
  return {
    table: totals,
    on: sql`${totals.lead} = ${leadArtist} and ${totals.album} = ${plays.album}`,
    count: sql<number>`coalesce(max(${totals.count}), 0)`,
  };
}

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
    readonly commaNames?: ReadonlyArray<string>;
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
      const listens = albumListens(db, tallied);
      const artist = creditedArtist(input.commaNames ?? []);
      const raw: unknown = await db.batch([
        db
          .select({
            plays: count,
            tracks: sql<number>`count(distinct ${plays.uri})`,
            artists: sql<number>`count(distinct ${artist})`,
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
            title: sql<string>`${artist}`.as("credited_artist"),
            detail: sql<string>`''`,
            uri: sql<null>`null`,
            sample: sql<string>`min(${plays.uri})`,
            plays: count,
          })
          .from(plays)
          .where(and(tallied, notRemoved(artist, input.hidden)))
          .groupBy(artist)
          .orderBy(desc(count), asc(artist))
          .limit(10),
        db
          .select({
            title: plays.album,
            detail: sql<string>`min(${plays.artist})`.as("credit_start"),
            detailEnd: sql<string>`max(${plays.artist})`.as("credit_end"),
            uri: sql<null>`null`,
            sample: albumSample.as("album_sample"),
            plays: count,
            listens: listens.count.as("album_listens"),
          })
          .from(plays)
          .leftJoin(listens.table, listens.on)
          .where(tallied)
          .groupBy(leadArtist, plays.album)
          .orderBy(desc(listens.count), desc(count), asc(plays.album), asc(leadArtist))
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
