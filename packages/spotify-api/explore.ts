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
    CREATE INDEX play_tracks ON plays(uri);`);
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
  const lookup = db.prepare(`WITH all_plays AS (
    SELECT * FROM plays
    UNION ALL
    SELECT uri,title,artist,album,played_at,NULL FROM main.spotify_recent_plays
    WHERE played_at>(SELECT max(ended_at) FROM plays)
  ), ranked AS (
    SELECT uri,title,artist,album,max(ended_at) endedAt,count(*) events,total(ms_played)/3600000 hours
    FROM all_plays WHERE ended_at>=? AND ended_at<? AND
      (?='' OR instr(lower(artist||' '||title||' '||album),?)>0)
    GROUP BY uri ORDER BY CASE WHEN ?='top' THEN count(*) END DESC, endedAt DESC,uri LIMIT 25 OFFSET ?
  ) SELECT ranked.*,covers.image artwork FROM ranked LEFT JOIN covers USING(uri)`);
  return {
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
        !["recent", "top"].includes(sort)
      ) {
        return null;
      }
      const results = rows(
        lookup.all(year, year ? String(Number(year) + 1) : "9999", q, q, sort, offset),
      );
      return {
        more: results.length > 24,
        items: results.slice(0, 24).map(({ uri, artwork, ...item }) => {
          const id = /^spotify:track:([a-zA-Z0-9]{22})$/.exec(uri)?.[1];
          return {
            ...item,
            url: id ? `https://open.spotify.com/track/${id}` : null,
            artwork:
              artwork && /^https:\/\/i\.scdn\.co\/image\/[a-f0-9]+$/i.test(artwork)
                ? artwork
                : null,
          };
        }),
      };
    },
    close: () => db.close(),
  };
}
