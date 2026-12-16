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
    const hasScrobbles = count(
      "SELECT count(*) AS total FROM sqlite_master WHERE type='table' AND name='lastfm_scrobbles'",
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
    const live = count(
      "SELECT count(*) AS total FROM sqlite_master WHERE type='table' AND name='spotify_recent_plays'",
    );
    const recent = Schema.decodeUnknownSync(Schema.Array(Recent))(
      db
        .query(`SELECT title, artist, ended_at AS endedAt FROM spotify_listening_events
      WHERE kind='track' AND title IS NOT NULL AND artist IS NOT NULL AND ms_played>0
      ${live ? "UNION ALL SELECT title,artist,played_at FROM spotify_recent_plays WHERE played_at > (SELECT max(ended_at) FROM spotify_listening_events)" : ""}
      ORDER BY endedAt DESC LIMIT 10`)
        .all(),
    );
    return {
      ...summary,
      years,
      recent,
      scrobbles: hasScrobbles ? count("SELECT count(*) AS total FROM lastfm_scrobbles") : null,
    };
  } finally {
    db.close();
  }
}
