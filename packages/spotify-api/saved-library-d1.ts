import type { D1Database } from "@cloudflare/workers-types";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { SQLWrapper } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Effect, Schema } from "effect";
import { historySync, libraryEntries, savedTracks as saved } from "./history-schema";
import { listeningLink } from "./listening";
import type { ListeningVisibility } from "./listening";
import { ListeningUnavailable, notHiddenTrack } from "./listening-d1";
import { LibraryItem, SavedPage, SavedTrack, savedPageSize } from "./saved-library";
import type { SavedCursor, SavedFilter } from "./saved-library";

const search = (q: string, columns: Readonly<Record<"title" | "artist" | "album", SQLWrapper>>) =>
  q
    ? sql`(instr(lower(${columns.title}), lower(${q})) > 0
        or instr(lower(${columns.artist}), lower(${q})) > 0
        or instr(lower(${columns.album}), lower(${q})) > 0)`
    : undefined;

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
              search(q, entries),
            ),
          )
          .orderBy(asc(sql`${entries.title} collate nocase`), asc(entries.entryId))
          .limit(savedPageSize + 1)
          .offset(offset);
        const items = Schema.decodeUnknownSync(Schema.Array(LibraryItem))(rows);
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
            search(q, saved),
            after && "trackId" in after
              ? sql`(${saved.savedAt}, ${saved.trackId}) < (${after.savedAt}, ${after.trackId})`
              : undefined,
          ),
        )
        .orderBy(desc(saved.savedAt), desc(saved.trackId))
        .limit(savedPageSize + 1);
      const decoded = Schema.decodeUnknownSync(Schema.Array(SavedTrack))(rows);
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
