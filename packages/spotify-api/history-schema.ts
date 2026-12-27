import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const libraryTagOverrides = sqliteTable("library_tag_overrides", {
  subjectKey: text("subject_key").primaryKey(),
  tags: text("tags"),
  revision: integer("revision").notNull(),
});

export const listeningObservations = sqliteTable(
  "listening_observations",
  {
    source: text("source").notNull(),
    observedAt: integer("observed_at").notNull(),
    checkedAt: integer("checked_at").notNull(),
    reason: text("reason").notNull(),
    addedCount: integer("added_count"),
    songs: text("songs").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.source, table.observedAt] }),
    check("observation_time", sql`${table.checkedAt} >= ${table.observedAt}`),
    check(
      "observation_reason",
      sql`${table.reason} in ('baseline', 'advanced', 'gap', 'uncertain')`,
    ),
    check("observation_count", sql`${table.addedCount} > 0`),
    check("observation_songs", sql`json_valid(${table.songs})`),
  ],
);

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
    savedAt: integer("saved_at"),
    seenAt: integer("seen_at"),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.service, table.kind, table.entryId] }),
    index("library_entries_dated").on(table.accountId, table.savedAt, table.seenAt),
  ],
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
    msPlayed: integer("ms_played"),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.playedAt, table.uri] })],
);

export const bandcampPlays = sqliteTable(
  "bandcamp_plays",
  {
    accountId: text("account_id").notNull(),
    playedAt: integer("played_at").notNull(),
    trackId: text("track_id").notNull(),
    listenedMs: integer("listened_ms").notNull(),
    durationMs: integer("duration_ms").notNull(),
    url: text("url").notNull(),
    artId: text("art_id"),
    collectedAt: integer("collected_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.trackId, table.playedAt] }),
    check("bandcamp_listened", sql`${table.listenedMs} > 0`),
    check("bandcamp_duration", sql`${table.durationMs} > 0`),
  ],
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
