import type { D1Database } from "@cloudflare/workers-types";
import { and, asc, desc, eq, gte, inArray, isNotNull, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Effect, Schema } from "effect";
import {
  historySync,
  libraryEntries,
  listeningPlays as plays,
  savedTracks as saved,
} from "./history-schema";
import { counted } from "./listening-d1";
import { listeningLink } from "./listening";
import type { ListeningVisibility } from "./listening";
import { ListeningUnavailable, notHidden, notHiddenTrack } from "./listening-d1";
import {
  LibraryItem,
  LibraryKind,
  LibraryService,
  SavedPage,
  SavedTrack,
  savedPageSize,
} from "./saved-library";
import type { SavedCursor, SavedFilter } from "./saved-library";
import { savedTrackPage, searchSavedItems } from "./saved-search";

const searchScanLimit = 50_000;

export function readSavedLibrary(
  binding: D1Database,
  input: {
    readonly filter: typeof SavedFilter.Type;
    readonly cursor: typeof SavedCursor.Type | null;
    readonly hidden: typeof ListeningVisibility.Type;
  },
) {
  return Effect.tryPromise({
    try: async () => {
      const db = drizzle(binding);
      const owner = db
        .select({ accountId: historySync.accountId })
        .from(historySync)
        .where(eq(historySync.source, "spotify"));
      const { cursor, filter, hidden } = input;
      const { service, kind, q } = filter;
      const after = cursor?.after;
      if (service !== "spotify" || kind !== "track") {
        const entries = libraryEntries;
        const offset = after && "offset" in after ? after.offset : 0;
        const artist =
          kind === "artist"
            ? sql`coalesce(nullif(${entries.artist}, ''), ${entries.title})`
            : entries.artist;
        const album =
          kind === "album"
            ? sql`coalesce(nullif(${entries.album}, ''), ${entries.title})`
            : entries.album;
        const rows = await db
          .select({
            title: entries.title,
            artist: entries.artist,
            album: entries.album,
            url: entries.url,
            savedAt: sql<null>`null`,
          })
          .from(entries)
          .where(
            and(
              eq(entries.accountId, owner),
              eq(entries.service, service),
              eq(entries.kind, kind),
              ...notHiddenTrack({ artist, album }, hidden),
            ),
          )
          .orderBy(asc(sql`${entries.title} collate nocase`), asc(entries.entryId))
          .limit(q ? searchScanLimit + 1 : savedPageSize + 1)
          .offset(q ? 0 : offset);
        if (q && rows.length > searchScanLimit) {
          throw new ListeningUnavailable();
        }
        const decoded = Schema.decodeUnknownSync(Schema.Array(LibraryItem))(rows);
        const items = q ? searchSavedItems(decoded, q).slice(offset) : decoded;
        return SavedPage.make({
          items: items.slice(0, savedPageSize),
          nextCursor:
            items.length > savedPageSize
              ? JSON.stringify({ ...filter, after: { offset: offset + savedPageSize } })
              : null,
          artwork: {},
        });
      }
      const rows = await db
        .select({
          trackId: saved.trackId,
          title: saved.title,
          artist: saved.artist,
          album: saved.album,
          savedAt: saved.savedAt,
        })
        .from(saved)
        .where(
          and(
            eq(saved.accountId, owner),
            ...notHiddenTrack(
              {
                uri: sql`'spotify:track:' || ${saved.trackId}`,
                artist: saved.artist,
                album: saved.album,
              },
              hidden,
            ),
            !q && after && "trackId" in after
              ? sql`(${saved.savedAt}, ${saved.trackId}) < (${after.savedAt}, ${after.trackId})`
              : undefined,
          ),
        )
        .orderBy(desc(saved.savedAt), desc(saved.trackId))
        .limit(q ? searchScanLimit + 1 : savedPageSize + 1);
      if (q && rows.length > searchScanLimit) {
        throw new ListeningUnavailable();
      }
      const decoded = Schema.decodeUnknownSync(Schema.Array(SavedTrack))(rows);
      if (q) {
        return savedTrackPage(decoded, filter, cursor, hidden);
      }
      const items = decoded.slice(0, savedPageSize);
      const last = items.at(-1);
      return SavedPage.make({
        items: items.map(({ trackId, ...item }) => ({
          ...item,
          url: listeningLink(`spotify:track:${trackId}`),
        })),
        nextCursor:
          decoded.length > savedPageSize && last
            ? JSON.stringify({ ...filter, after: { savedAt: last.savedAt, trackId: last.trackId } })
            : null,
        artwork: {},
      });
    },
    catch: () => new ListeningUnavailable(),
  });
}

export const DatedLibraryEntry = Schema.Struct({
  service: LibraryService,
  kind: LibraryKind,
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
  url: Schema.NullOr(Schema.String),
  savedAt: Schema.NullOr(Schema.Int),
  seenAt: Schema.NullOr(Schema.Int),
});
export type DatedLibraryEntry = typeof DatedLibraryEntry.Type;

export const RecentPlayRow = Schema.Struct({
  playedAt: Schema.Int,
  uri: Schema.String,
  artist: Schema.String,
  album: Schema.String,
});
export type RecentPlayRow = typeof RecentPlayRow.Type;

export function readDatedLibraryEntries(
  binding: D1Database,
  hidden: typeof ListeningVisibility.Type,
) {
  return Effect.tryPromise({
    try: async () => {
      const db = drizzle(binding);
      const owner = db
        .select({ accountId: historySync.accountId })
        .from(historySync)
        .where(eq(historySync.source, "spotify"));
      const artist = sql`case when ${libraryEntries.kind} = 'artist' then coalesce(nullif(${libraryEntries.artist}, ''), ${libraryEntries.title}) else ${libraryEntries.artist} end`;
      const album = sql`case when ${libraryEntries.kind} = 'album' then coalesce(nullif(${libraryEntries.album}, ''), ${libraryEntries.title}) else ${libraryEntries.album} end`;
      const rows = await db
        .select({
          service: libraryEntries.service,
          kind: libraryEntries.kind,
          title: libraryEntries.title,
          artist: libraryEntries.artist,
          album: libraryEntries.album,
          url: libraryEntries.url,
          savedAt: libraryEntries.savedAt,
          seenAt: libraryEntries.seenAt,
        })
        .from(libraryEntries)
        .where(
          and(
            eq(libraryEntries.accountId, owner),
            inArray(libraryEntries.kind, ["track", "album", "artist"]),
            or(isNotNull(libraryEntries.savedAt), isNotNull(libraryEntries.seenAt)),
            ...notHiddenTrack({ artist, album }, hidden),
          ),
        )
        .orderBy(desc(sql`coalesce(${libraryEntries.savedAt}, ${libraryEntries.seenAt})`))
        .limit(2000);
      return Schema.decodeUnknownSync(Schema.Array(DatedLibraryEntry))(rows);
    },
    catch: () => new ListeningUnavailable(),
  });
}

export function readPlaysSince(
  binding: D1Database,
  input: { readonly since: number; readonly hidden: typeof ListeningVisibility.Type },
) {
  return Effect.tryPromise({
    try: async () => {
      const db = drizzle(binding);
      const owner = db
        .select({ accountId: historySync.accountId })
        .from(historySync)
        .where(eq(historySync.source, "spotify"));
      const rows = await db
        .select({
          playedAt: plays.playedAt,
          uri: plays.uri,
          artist: plays.artist,
          album: plays.album,
        })
        .from(plays)
        .where(
          and(
            eq(plays.accountId, owner),
            counted,
            gte(plays.playedAt, input.since),
            ...notHidden(input.hidden),
          ),
        )
        .orderBy(desc(plays.playedAt))
        .limit(25_000);
      return Schema.decodeUnknownSync(Schema.Array(RecentPlayRow))(rows);
    },
    catch: () => new ListeningUnavailable(),
  });
}
