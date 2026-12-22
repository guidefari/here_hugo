import type { D1Database } from "@cloudflare/workers-types";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Effect, Schema } from "effect";
import { BandcampAlbumLink, bandcampArtwork, bandcampUri } from "./bandcamp";
import type { BandcampPlay } from "./bandcamp";
import { bandcampPlays, historySync, libraryEntries, listeningPlays } from "./history-schema";

export class BandcampStorageError extends Schema.TaggedError<BandcampStorageError>()(
  "BandcampStorageError",
  { operation: Schema.Literals(["account", "save", "read"]) },
) {}

const attempt = <A>(operation: BandcampStorageError["operation"], work: () => Promise<A>) =>
  Effect.tryPromise({ try: work, catch: () => new BandcampStorageError({ operation }) });

const ownerId = Effect.fn("Bandcamp.ownerId")(function* (binding: D1Database) {
  const [owner] = yield* attempt("account", () =>
    drizzle(binding)
      .select({ accountId: historySync.accountId })
      .from(historySync)
      .where(eq(historySync.source, "spotify")),
  );
  return owner?.accountId ?? (yield* new BandcampStorageError({ operation: "account" }));
});

export const saveBandcampPlay = Effect.fn("Bandcamp.savePlay")(function* (
  binding: D1Database,
  play: BandcampPlay,
  now: number,
) {
  const accountId = yield* ownerId(binding);
  const db = drizzle(binding);
  yield* attempt("save", () =>
    db.batch([
      db
        .insert(bandcampPlays)
        .values({
          accountId,
          playedAt: play.startedAt,
          trackId: play.trackId,
          listenedMs: play.listenedMs,
          durationMs: play.durationMs,
          url: play.url,
          artId: play.artId,
          collectedAt: now,
        })
        .onConflictDoUpdate({
          target: [bandcampPlays.accountId, bandcampPlays.trackId, bandcampPlays.playedAt],
          set: { listenedMs: sql`max(${bandcampPlays.listenedMs}, excluded.listened_ms)` },
        }),
      db
        .insert(listeningPlays)
        .values({
          accountId,
          playedAt: play.startedAt,
          uri: bandcampUri(play.trackId),
          title: play.title,
          artist: play.artist,
          album: play.album,
          collectedAt: now,
        })
        .onConflictDoNothing(),
    ]),
  );
});

const Release = Schema.Struct({
  trackId: Schema.String,
  url: Schema.String,
  artId: Schema.NullOr(Schema.String),
});
const decodeReleases = Schema.decodeUnknownEffect(Schema.Array(Release));

export interface BandcampReleases {
  readonly links: ReadonlyMap<string, string>;
  readonly artwork: Readonly<Record<string, string>>;
}
export const noBandcampReleases: BandcampReleases = { links: new Map(), artwork: {} };

export const readBandcampReleases = Effect.fn("Bandcamp.readReleases")(function* (
  binding: D1Database,
  uris: ReadonlyArray<string | null>,
) {
  const ids = new Set(
    uris.flatMap((uri) => (uri?.startsWith("bandcamp:track:") ? [uri.slice(15)] : [])),
  );
  if (ids.size === 0) {
    return noBandcampReleases;
  }
  const db = drizzle(binding);
  const owner = db
    .select({ accountId: historySync.accountId })
    .from(historySync)
    .where(eq(historySync.source, "spotify"));
  const rows = yield* attempt("read", () =>
    db
      .selectDistinct({
        trackId: bandcampPlays.trackId,
        url: bandcampPlays.url,
        artId: bandcampPlays.artId,
      })
      .from(bandcampPlays)
      .where(
        and(
          eq(bandcampPlays.accountId, owner),
          sql`${bandcampPlays.trackId} in (select value from json_each(${JSON.stringify([...ids])}))`,
        ),
      ),
  ).pipe(
    Effect.flatMap((raw) =>
      decodeReleases(raw).pipe(
        Effect.mapError(() => new BandcampStorageError({ operation: "read" })),
      ),
    ),
  );
  return {
    links: new Map(rows.map((row) => [bandcampUri(row.trackId), row.url])),
    artwork: Object.fromEntries(
      rows.flatMap((row) =>
        row.artId === null ? [] : [[bandcampUri(row.trackId), bandcampArtwork(row.artId)]],
      ),
    ),
  } satisfies BandcampReleases;
});

const isAlbumLink = Schema.is(BandcampAlbumLink);

export const readSavedBandcampAlbums = Effect.fn("Bandcamp.readSavedAlbums")(function* (
  binding: D1Database,
) {
  const db = drizzle(binding);
  const owner = db
    .select({ accountId: historySync.accountId })
    .from(historySync)
    .where(eq(historySync.source, "spotify"));
  const rows = yield* attempt("read", () =>
    db
      .select({
        title: libraryEntries.title,
        artist: libraryEntries.artist,
        url: libraryEntries.url,
      })
      .from(libraryEntries)
      .where(
        and(
          eq(libraryEntries.accountId, owner),
          eq(libraryEntries.service, "bandcamp"),
          eq(libraryEntries.kind, "album"),
        ),
      )
      .orderBy(libraryEntries.entryId),
  );
  return rows.flatMap(({ title, artist, url }) =>
    isAlbumLink(url) ? [{ title, artist, url }] : [],
  );
});
