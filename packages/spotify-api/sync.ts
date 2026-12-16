import { Database } from "bun:sqlite";
import { join } from "node:path";
import { archiveDirectory, spotuifyAccess } from "./local-session";
import { recentPlays } from "./spotify";

export async function sync(remember?: (uri: string, image: string | null) => void) {
  const rows = await recentPlays(spotuifyAccess());
  const db = new Database(join(archiveDirectory, "listening.sqlite"), {
    create: false,
    readwrite: true,
  });
  try {
    return db.transaction(() => {
      db.run(`CREATE TABLE IF NOT EXISTS spotify_recent_plays (
        played_at TEXT NOT NULL, uri TEXT NOT NULL, title TEXT NOT NULL,
        artist TEXT NOT NULL, album TEXT NOT NULL, PRIMARY KEY (played_at, uri)
      )`);
      const insert = db.prepare(`INSERT INTO spotify_recent_plays
        (played_at,uri,title,artist,album) VALUES (?,?,?,?,?)
        ON CONFLICT (played_at,uri) DO NOTHING`);
      let added = 0;
      for (const row of rows) {
        remember?.(row.uri, row.artwork);
        added += insert.run(row.playedAt, row.uri, row.title, row.artist, row.album).changes;
      }
      return {
        received: rows.length,
        added,
        oldest: rows.at(-1)?.playedAt,
        newest: rows[0]?.playedAt,
      };
    })();
  } finally {
    db.close();
  }
}
