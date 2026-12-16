import { Database } from "bun:sqlite";
import { join } from "node:path";
import { archiveDirectory, spotuifyAccess } from "./local-session";
import { recentPlays } from "./spotify";
import { Schema } from "effect";

export async function sync(remember?: (uri: string, image: string | null) => void) {
  const db = new Database(join(archiveDirectory, "listening.sqlite"), {
    create: false,
    readwrite: true,
  });
  try {
    const table = db
      .query("SELECT name FROM sqlite_master WHERE type='table' AND name='spotify_recent_plays'")
      .get();
    let after: number | undefined;
    if (table) {
      const checkpoint = Schema.decodeUnknownSync(
        Schema.Struct({ playedAt: Schema.NullOr(Schema.String) }),
      )(db.query("SELECT MAX(played_at) playedAt FROM spotify_recent_plays").get());
      if (checkpoint.playedAt) {
        const timestamp = Date.parse(checkpoint.playedAt);
        if (!Number.isFinite(timestamp)) {
          throw new Error("Invalid history checkpoint");
        }
        after = Math.max(0, timestamp - 5 * 60_000);
      }
    }
    const rows = await recentPlays(spotuifyAccess(), after);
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
