import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const savedTracks = sqliteTable(
  "saved_tracks",
  {
    accountId: text("account_id").notNull(),
    trackId: text("track_id").notNull(),
    title: text("title").notNull(),
    artist: text("artist").notNull(),
    album: text("album").notNull(),
    savedAt: integer("saved_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.trackId] }),
    index("saved_tracks_page").on(table.accountId, table.savedAt, table.trackId),
  ],
);

export const libraryEntries = sqliteTable(
  "library_entries",
  {
    accountId: text("account_id").notNull(),
    service: text("service").notNull(),
    kind: text("kind").notNull(),
    entryId: text("entry_id").notNull(),
    title: text("title").notNull(),
    artist: text("artist").notNull(),
    album: text("album").notNull(),
    url: text("url"),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.service, table.kind, table.entryId] })],
);

export const listeningPlays = sqliteTable(
  "listening_plays",
  {
    accountId: text("account_id").notNull(),
    playedAt: integer("played_at").notNull(),
    uri: text("uri").notNull(),
    title: text("title").notNull(),
    artist: text("artist").notNull(),
    album: text("album").notNull(),
    collectedAt: integer("collected_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.playedAt, table.uri] })],
);

export const historySync = sqliteTable("history_sync", {
  source: text("source").primaryKey(),
  accountId: text("account_id"),
  checkpointAt: integer("checkpoint_at"),
  startedAt: integer("started_at"),
  lastSuccessAt: integer("last_success_at"),
  lastFailureAt: integer("last_failure_at"),
  failureKind: text("failure_kind"),
  leaseId: text("lease_id"),
  leaseUntil: integer("lease_until").notNull().default(0),
  coverageWarningAt: integer("coverage_warning_at"),
});
