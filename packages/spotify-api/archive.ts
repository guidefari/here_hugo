import { Database } from "bun:sqlite";
import { Schema } from "effect";

const Count = Schema.Struct({ total: Schema.Int });
const Summary = Schema.Struct({ events: Schema.Int, tracks: Schema.Int, hours: Schema.Number });
const Year = Schema.Struct({ year: Schema.Int, events: Schema.Int, hours: Schema.Number });
const Recent = Schema.Struct({
  title: Schema.String,
  artist: Schema.String,
  endedAt: Schema.String,
});

export function archiveSummary(path: string) {
  const db = new Database(path, { readonly: true });
  try {
    const count = (sql: string) => Schema.decodeUnknownSync(Count)(db.query(sql).get()).total;
    const tables = new Set(
      Schema.decodeUnknownSync(Schema.Array(Schema.Struct({ name: Schema.String })))(
        db.query("SELECT name FROM sqlite_master WHERE type='table'").all(),
      ).map((row) => row.name),
    );
    const summary = Schema.decodeUnknownSync(Summary)(
      db
        .query(`
      SELECT count(*) AS events, count(DISTINCT uri) AS tracks, total(ms_played)/3600000 AS hours
      FROM spotify_listening_events WHERE kind='track'`)
        .get(),
    );
    const years = Schema.decodeUnknownSync(Schema.Array(Year))(
      db
        .query(`
      SELECT CAST(substr(ended_at,1,4) AS INTEGER) AS year, count(*) AS events,
             total(ms_played)/3600000 AS hours
      FROM spotify_listening_events WHERE kind='track' GROUP BY year ORDER BY year`)
        .all(),
    );
    const live = tables.has("spotify_recent_plays");
    const recent = Schema.decodeUnknownSync(Schema.Array(Recent))(
      db
        .query(`SELECT title, artist, ended_at AS endedAt FROM spotify_listening_events
      WHERE kind='track' AND title IS NOT NULL AND artist IS NOT NULL AND ms_played>0
      ${live ? "UNION ALL SELECT title,artist,played_at FROM spotify_recent_plays WHERE played_at > (SELECT max(ended_at) FROM spotify_listening_events)" : ""}
      ORDER BY endedAt DESC LIMIT 10`)
        .all(),
    );
    const overlap = tables.has("music_library_sources")
      ? Schema.decodeUnknownSync(
          Schema.Struct({
            entries: Schema.Int,
            groups: Schema.Int,
            shared: Schema.Int,
            allThree: Schema.Int,
          }),
        )(
          db
            .query(`SELECT total(entries) entries,count(*) groups,
          total(services>1) shared,total(services=3) allThree
          FROM music_library_groups WHERE kind='tracks'`)
            .get(),
        )
      : null;
    return {
      overlap,
      ...summary,
      years,
      recent,
      scrobbles: tables.has("lastfm_scrobbles")
        ? count("SELECT count(*) AS total FROM lastfm_scrobbles")
        : null,
      library: tables.has("spotify_saved_tracks")
        ? {
            saved: count("SELECT count(*) AS total FROM spotify_saved_tracks"),
            playlists: count("SELECT count(*) AS total FROM spotify_playlists"),
            entries: count("SELECT count(*) AS total FROM spotify_playlist_items"),
            matched: count(
              "SELECT count(*) AS total FROM spotify_saved_tracks WHERE uri IN (SELECT uri FROM spotify_listening_events WHERE kind='track')",
            ),
          }
        : null,
    };
  } finally {
    db.close();
  }
}
