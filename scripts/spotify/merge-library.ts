import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";

const root = join(homedir(), ".local/share/spotify-guidefari");
const supplement = join(root, "supplement/supplement.sqlite");
if (!existsSync(supplement)) {
  throw new Error("Missing Spotify API snapshot");
}
const db = new Database(join(root, "listening.sqlite"), { create: false, readwrite: true });
const Count = Schema.Struct({ n: Schema.Int });
const count = (sql: string) => Schema.decodeUnknownSync(Count)(db.query(sql).get()).n;

function merge() {
  if (count("SELECT count(*) n FROM main.sqlite_master WHERE name='spotify_saved_tracks'")) {
    return verify();
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS spotify_saved_tracks (
      uri TEXT PRIMARY KEY NOT NULL, added_at TEXT NOT NULL, title TEXT NOT NULL,
      artists_json TEXT NOT NULL, album_uri TEXT, album TEXT, duration_ms INTEGER,
      isrc TEXT, fetched_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS spotify_playlists (
      uri TEXT PRIMARY KEY NOT NULL, snapshot_id TEXT NOT NULL, name TEXT NOT NULL,
      is_public INTEGER, item_count INTEGER NOT NULL, fetched_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS spotify_playlist_items (
      playlist_uri TEXT NOT NULL REFERENCES spotify_playlists(uri),
      position INTEGER NOT NULL, item_uri TEXT NOT NULL, added_at_ms INTEGER,
      source TEXT NOT NULL, PRIMARY KEY(playlist_uri,position)
    );
    CREATE INDEX IF NOT EXISTS spotify_playlist_item_uri ON spotify_playlist_items(item_uri);

    INSERT INTO spotify_saved_tracks
      SELECT j.value->>'$.track.uri',j.value->>'$.added_at',j.value->>'$.track.name',
             j.value->'$.track.artists',j.value->>'$.track.album.uri',j.value->>'$.track.album.name',
             j.value->>'$.track.duration_ms',j.value->>'$.track.external_ids.isrc',a.fetched_at
      FROM incoming.spotify_api_pages a,json_each(a.response_json,'$.items') j
      WHERE a.resource='saved_tracks';
    INSERT INTO spotify_playlists
      SELECT j.value->>'$.uri',j.value->>'$.snapshot_id',j.value->>'$.name',
             j.value->>'$.public',j.value->>'$.tracks.total',min(a.fetched_at)
      FROM incoming.spotify_api_pages a,json_each(a.response_json,'$.items') j
      WHERE a.resource='playlists'
      GROUP BY 1,2,3,4,5;
    INSERT INTO spotify_playlist_items
      SELECT p.uri,i.position,i.item_uri,i.added_at_ms,'spotuify'
      FROM incoming.playlist_items i JOIN spotify_playlists p
        ON p.uri=i.playlist_id AND p.snapshot_id=i.snapshot_id_at_fetch
      WHERE NOT EXISTS (SELECT 1 FROM incoming.spotify_api_pages a
        WHERE 'spotify:'||a.resource=p.uri);
    INSERT INTO spotify_playlist_items
      SELECT 'spotify:'||a.resource,a.offset+j.key,
             coalesce(j.value->>'$.item.uri',j.value->>'$.track.uri'),
             unixepoch(j.value->>'$.added_at')*1000,'spotify'
      FROM incoming.spotify_api_pages a,json_each(a.response_json,'$.items') j
      WHERE a.resource LIKE 'playlist:%';
  `);
  return verify();
}

function verify() {
  const saved = count("SELECT count(*) n FROM spotify_saved_tracks");
  const playlists = count("SELECT count(*) n FROM spotify_playlists");
  const items = count("SELECT count(*) n FROM spotify_playlist_items");
  const incomplete = count(`SELECT count(*) n FROM (
    SELECT p.uri FROM spotify_playlists p LEFT JOIN spotify_playlist_items i ON i.playlist_uri=p.uri
    GROUP BY p.uri HAVING count(i.position)<>p.item_count OR min(i.position)<>0 OR max(i.position)<>p.item_count-1
  )`);
  if (
    saved !==
      count("SELECT max(total) n FROM incoming.spotify_api_pages WHERE resource='saved_tracks'") ||
    playlists !== count("SELECT count(*) n FROM incoming.playlists") ||
    !saved ||
    !playlists ||
    incomplete ||
    count("SELECT count(*) n FROM incoming.spotify_api_failures")
  ) {
    throw new Error("Incomplete Spotify library: rolled back");
  }
  const changed = count(`SELECT count(*) n FROM incoming.spotify_api_pages a
    JOIN json_each(a.response_json,'$.items') j
    LEFT JOIN spotify_playlists p ON p.uri=j.value->>'$.uri' AND p.snapshot_id=j.value->>'$.snapshot_id'
    WHERE a.resource='playlists' AND p.uri IS NULL`);
  const missing = count(`SELECT count(*) n FROM incoming.spotify_api_pages a
    JOIN json_each(a.response_json,'$.items') j
    LEFT JOIN spotify_saved_tracks s ON s.uri=j.value->>'$.track.uri' AND s.added_at=j.value->>'$.added_at'
    WHERE a.resource='saved_tracks' AND s.uri IS NULL`);
  if (changed || missing) {
    throw new Error("Snapshot mismatch: refusing to replace existing library");
  }
  return { saved, playlists, items };
}

try {
  db.run("PRAGMA foreign_keys=ON");
  db.run("PRAGMA busy_timeout=5000");
  db.run("ATTACH DATABASE ? AS incoming", [supplement]);
  console.log(db.transaction(merge)());
} finally {
  db.close();
}
