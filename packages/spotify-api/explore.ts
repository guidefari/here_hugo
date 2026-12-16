import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { Schema } from "effect";

const rows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      uri: Schema.String,
      title: Schema.String,
      artist: Schema.String,
      album: Schema.String,
      events: Schema.Int,
      hours: Schema.Number,
      endedAt: Schema.String,
      artwork: Schema.NullOr(Schema.String),
    }),
  ),
);

export function explorer(database: string, supplement: string) {
  const db = new Database(database, { readonly: true });
  db.exec(`PRAGMA temp_store=MEMORY;
    CREATE TEMP TABLE covers(uri TEXT PRIMARY KEY, image TEXT);
    CREATE TEMP TABLE plays AS SELECT uri,title,artist,coalesce(album,'') album,ended_at,ms_played
      FROM main.spotify_listening_events WHERE kind='track' AND ms_played>0
      AND title IS NOT NULL AND artist IS NOT NULL;
    CREATE INDEX play_times ON plays(ended_at);
    CREATE INDEX play_tracks ON plays(uri);
    CREATE TEMP TABLE IF NOT EXISTS empty_recent(played_at,uri,title,artist,album);`);
  if (existsSync(supplement)) {
    db.run("ATTACH DATABASE ? AS cache", [supplement]);
    db.exec(`INSERT OR IGNORE INTO covers SELECT uri,image_url FROM cache.media_items
      WHERE kind='track' AND image_url LIKE 'https://i.scdn.co/image/%';
      DETACH DATABASE cache;
      WITH sleeves AS (
        SELECT artist,album,min(image) image FROM plays JOIN covers USING(uri)
        WHERE artist<>'' AND album<>'' GROUP BY artist,album HAVING count(DISTINCT image)=1
      )
      INSERT OR IGNORE INTO covers SELECT uri,min(image) FROM plays JOIN sleeves USING(artist,album)
        GROUP BY uri HAVING count(DISTINCT image)=1;`);
  }
  const cover = db.prepare("INSERT OR REPLACE INTO covers VALUES (?,?)");
  const known = db.prepare(
    "SELECT image FROM plays LEFT JOIN covers USING(uri) WHERE uri=? LIMIT 1",
  );
  const recent = db
    .query("SELECT name FROM main.sqlite_master WHERE name='spotify_recent_plays'")
    .get()
    ? "main.spotify_recent_plays"
    : "empty_recent";
  const albumCover = db.prepare(`SELECT min(image) artwork FROM plays JOIN covers USING(uri)
    WHERE artist=? COLLATE NOCASE AND album=? COLLATE NOCASE HAVING count(DISTINCT image)=1`);
  const lookup = db.prepare(`WITH all_plays AS (
    SELECT * FROM plays
    UNION ALL
    SELECT uri,title,artist,album,played_at,NULL FROM ${recent}
    WHERE played_at>(SELECT max(ended_at) FROM plays)
  ), ranked AS (
    SELECT uri,title,artist,album,max(ended_at) endedAt,count(*) events,total(ms_played)/3600000 hours
    FROM all_plays p WHERE ended_at>=? AND ended_at<? AND
      (?='' OR instr(lower(artist||' '||title||' '||album),?)>0)
    AND (?<>'repeat' OR unixepoch(ended_at)>=unixepoch(?, '-30 days'))
    GROUP BY uri
    HAVING (?<>'repeat' OR events>=2)
      AND (?<>'rediscover' OR (events>=3 AND p.uri NOT IN (
        SELECT uri FROM all_plays WHERE ended_at>=?
      )))
    ORDER BY CASE WHEN ?<>'recent' THEN count(*) END DESC, endedAt DESC,uri LIMIT 25 OFFSET ?
  ) SELECT ranked.*,covers.image artwork FROM ranked LEFT JOIN covers USING(uri)`);
  return {
    coverFor(uri: string) {
      const row = known.get(uri);
      return row
        ? Schema.decodeUnknownSync(Schema.Struct({ image: Schema.NullOr(Schema.String) }))(row)
            .image
        : undefined;
    },
    albumArt(artist: string, album: string) {
      if (!album || !artist) {
        return null;
      }
      const row = albumCover.get(artist, album);
      return row
        ? Schema.decodeUnknownSync(Schema.Struct({ artwork: Schema.String }))(row).artwork
        : null;
    },
    remember(this: void, uri: string, image: string | null) {
      if (image) {
        cover.run(uri, image);
      }
    },
    search(params: URLSearchParams) {
      const year = params.get("year") ?? "";
      const q = (params.get("q") ?? "").trim().toLowerCase();
      const offset = Number(params.get("offset") ?? 0);
      const sort = params.get("sort") ?? "top";
      if (
        (year && !/^20\d\d$/.test(year)) ||
        q.length > 120 ||
        !Number.isSafeInteger(offset) ||
        offset < 0 ||
        !["recent", "top", "repeat", "rediscover"].includes(sort)
      ) {
        return null;
      }
      const end = year ? String(Number(year) + 1) : "9999";
      const anchor = new Date(Math.min(Date.now(), Date.UTC(Number(end), 0, 1))).toISOString();
      const results = rows(
        lookup.all(
          year,
          end,
          q,
          q,
          sort,
          anchor,
          sort,
          sort,
          new Date(Date.now() - 365 * 86_400_000).toISOString(),
          sort,
          offset,
        ),
      );
      return {
        more: results.length > 24,
        items: results.slice(0, 24).map(({ uri, artwork, ...item }) => {
          const id = /^spotify:track:([a-zA-Z0-9]{22})$/.exec(uri)?.[1];
          const fallback = id ? `/api/artwork/${id}` : null;
          return {
            ...item,
            url: id ? `https://open.spotify.com/track/${id}` : null,
            artwork:
              artwork && /^https:\/\/i\.scdn\.co\/image\/[a-f0-9]+$/i.test(artwork)
                ? artwork
                : fallback,
          };
        }),
      };
    },
    close: () => db.close(),
  };
}
