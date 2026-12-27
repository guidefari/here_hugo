import type { D1Database } from "@cloudflare/workers-types";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Effect, Schema } from "effect";
import { historySync, listeningPlays as plays } from "./history-schema";
import { albumSample, counted, leadArtist, ListeningUnavailable } from "./listening-d1";

const Samples = Schema.Array(Schema.Struct({ sample: Schema.String }));

export function readPlayedAlbums(binding: D1Database, minimumPlays: number) {
  return Effect.tryPromise({
    try: async () => {
      const db = drizzle(binding);
      const owner = db
        .select({ accountId: historySync.accountId })
        .from(historySync)
        .where(eq(historySync.source, "spotify"));
      const raw: unknown = await db
        .select({ sample: albumSample.as("album_sample") })
        .from(plays)
        .where(and(eq(plays.accountId, owner), counted, sql`${plays.uri} like 'spotify:track:%'`))
        .groupBy(leadArtist, plays.album)
        .having(sql`count(*) >= ${minimumPlays}`);
      return Schema.decodeUnknownSync(Samples)(raw).map(({ sample }) => sample);
    },
    catch: () => new ListeningUnavailable(),
  });
}
