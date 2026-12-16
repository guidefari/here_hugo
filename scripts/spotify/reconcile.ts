import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";

const Totals = Schema.Struct({
  scrobbles: Schema.Int,
  linked: Schema.Int,
  oldest: Schema.Int,
  newest: Schema.Int,
});

export function reconcile(db: Database, source: string, expected: number) {
  if (!existsSync(source)) {
    throw new Error("Missing Last.fm database");
  }
  db.run("PRAGMA busy_timeout=5000");
  db.run("PRAGMA foreign_keys=ON");
  db.run("ATTACH DATABASE ? AS incoming", [source]);
  try {
    return db.transaction(() => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS lastfm_scrobbles (
          page INTEGER NOT NULL, position INTEGER NOT NULL,
          artist TEXT NOT NULL, track TEXT NOT NULL, cover TEXT,
          timestamp_unix INTEGER NOT NULL, timestamp_precision TEXT NOT NULL,
          PRIMARY KEY (page,position)
        );
        CREATE TABLE IF NOT EXISTS lastfm_spotify_matches (
          page INTEGER NOT NULL, position INTEGER NOT NULL,
          event_id TEXT NOT NULL UNIQUE REFERENCES spotify_listening_events(id),
          delta_seconds INTEGER NOT NULL CHECK (abs(delta_seconds) <= 5),
          PRIMARY KEY (page,position),
          FOREIGN KEY (page,position) REFERENCES lastfm_scrobbles(page,position)
        );
        INSERT INTO main.lastfm_scrobbles
          SELECT page,position,artist,track,cover,timestamp_unix,timestamp_precision
          FROM incoming.lastfm_scrobbles WHERE true
          ON CONFLICT (page,position) DO NOTHING;
        CREATE INDEX IF NOT EXISTS lastfm_time ON lastfm_scrobbles(timestamp_unix);
      `);
      const difference = db
        .query(`
        SELECT page,position,artist,track,cover,timestamp_unix,timestamp_precision
        FROM incoming.lastfm_scrobbles
        EXCEPT SELECT * FROM main.lastfm_scrobbles LIMIT 1`)
        .get();
      const count = Schema.decodeUnknownSync(Schema.Struct({ n: Schema.Int }))(
        db.query("SELECT COUNT(*) AS n FROM incoming.lastfm_scrobbles").get(),
      );
      if (difference || count.n !== expected) {
        throw new Error("Incomplete or conflicting Last.fm snapshot");
      }
      db.exec(`
        WITH plays AS (
          SELECT id,artist,title,unixepoch(ended_at)-round(ms_played/1000.0) AS started
          FROM spotify_listening_events WHERE kind='track' AND ms_played>0 AND offline=0
        ), candidates AS (
          SELECT l.page,l.position,p.id,l.timestamp_unix-p.started AS delta,
            count(*) OVER (PARTITION BY l.page,l.position) AS scrobble_candidates,
            count(*) OVER (PARTITION BY p.id) AS play_candidates
          FROM plays p JOIN main.lastfm_scrobbles l
            ON l.timestamp_unix BETWEEN p.started-5 AND p.started+5
            AND l.artist=p.artist COLLATE NOCASE AND l.track=p.title COLLATE NOCASE
          WHERE l.timestamp_precision='second'
        )
        INSERT INTO main.lastfm_spotify_matches
          SELECT page,position,id,delta FROM candidates
          WHERE scrobble_candidates=1 AND play_candidates=1
          ON CONFLICT (page,position) DO NOTHING;
      `);
      const totals = Schema.decodeUnknownSync(Totals)(
        db
          .query(`
        SELECT count(*) AS scrobbles, min(timestamp_unix) AS oldest, max(timestamp_unix) AS newest,
          (SELECT count(*) FROM lastfm_spotify_matches) AS linked
        FROM main.lastfm_scrobbles`)
          .get(),
      );
      if (totals.scrobbles !== expected) {
        throw new Error("Unexpected destination count");
      }
      return totals;
    })();
  } finally {
    db.exec("DETACH DATABASE incoming");
  }
}

if (import.meta.main) {
  const root = join(homedir(), ".local/share/spotify-guidefari");
  const db = new Database(join(root, "listening.sqlite"), { readwrite: true, create: false });
  try {
    console.log(reconcile(db, join(root, "lastfm/lastfm.sqlite"), 43_630));
  } finally {
    db.close();
  }
}
