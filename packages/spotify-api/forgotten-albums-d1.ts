import type { D1Database } from "@cloudflare/workers-types";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Effect, Schema } from "effect";
import { historySync, listeningPlays as plays } from "./history-schema";
import { ForgottenAlbum } from "./listening";
import type { ListeningVisibility } from "./listening";
import {
  albumSample,
  counted,
  leadArtist,
  ListeningUnavailable,
  notHidden,
  sharedCredit,
} from "./listening-d1";

export const forgottenRules = { plays: 30, songs: 4, quietMs: 182 * 86_400_000 };

const Rows = Schema.Array(
  Schema.Struct({ ...ForgottenAlbum.fields, uri: Schema.Null, detailEnd: Schema.String }),
);

export function readForgottenAlbums(
  binding: D1Database,
  input: { readonly now: number; readonly hidden: typeof ListeningVisibility.Type },
) {
  return Effect.tryPromise({
    try: async (): Promise<ReadonlyArray<typeof ForgottenAlbum.Type>> => {
      const db = drizzle(binding);
      const owner = db
        .select({ accountId: historySync.accountId })
        .from(historySync)
        .where(eq(historySync.source, "spotify"));
      const count = sql<number>`count(*)`;
      const raw: unknown = await db
        .select({
          title: sql<string>`min(${plays.album})`.as("album_title"),
          detail: sql<string>`min(${plays.artist})`.as("credit_start"),
          detailEnd: sql<string>`max(${plays.artist})`.as("credit_end"),
          uri: sql<null>`null`.as("album_uri"),
          sample: albumSample.as("album_sample"),
          plays: count.as("album_plays"),
          last: sql<number>`max(${plays.playedAt})`.as("album_last"),
        })
        .from(plays)
        .where(
          and(
            eq(plays.accountId, owner),
            counted,
            sql`trim(${plays.album}) <> '' and lower(${plays.album}) <> 'unknown album'`,
            ...notHidden(input.hidden),
          ),
        )
        .groupBy(leadArtist, plays.album)
        .having(
          sql`count(*) >= ${forgottenRules.plays}
            and count(distinct case when ${plays.uri} like 'spotify:track:%' then ${plays.uri} end) >= ${forgottenRules.songs}
            and max(${plays.playedAt}) < ${input.now - forgottenRules.quietMs}`,
        )
        .orderBy(desc(count), asc(leadArtist), asc(plays.album))
        .limit(1500);
      return Schema.decodeUnknownSync(Rows)(raw).map(({ detailEnd, ...album }) => ({
        ...album,
        detail: sharedCredit(album.detail, detailEnd),
      }));
    },
    catch: () => new ListeningUnavailable(),
  });
}
