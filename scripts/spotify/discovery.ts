import { CryptoHasher, spawnSync } from "bun";
import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";

const names = [
  "DaylistGenerated",
  "OnRepeatContents",
  "ReleaseRadarServedRecs",
  "AddedToCollection",
  "RemovedFromCollection",
  "AddedToPlaylist",
  "RemovedFromPlaylist",
] as const;

const uri = Schema.String.check(
  Schema.isPattern(/^spotify:(track|album|artist|show|prerelease|playlist):[a-zA-Z0-9]{22}$/),
);
const strings = Schema.Array(Schema.String);
const uris = Schema.Array(uri);
const common = { timestamp_utc: Schema.String };
const schemas = {
  DaylistGenerated: Schema.Struct({
    ...common,
    message_playlist_title: Schema.String,
    message_playlist_description: Schema.String,
    message_tracks: uris,
    message_title_terms: strings,
    message_description_terms: strings,
    message_recsplanation_terms: strings,
    message_timestamp: Schema.String,
    message_daypart: Schema.String,
    message_day_of_week: Schema.String,
    message_seed_uris: uris,
  }),
  OnRepeatContents: Schema.Struct({
    ...common,
    message_contents: uris,
    message_type: Schema.Literals(["ON_REPEAT", "BACKTRACKS"]),
  }),
  ReleaseRadarServedRecs: Schema.Struct({
    ...common,
    message_context_uri: uri,
    message_track_uris: uris,
  }),
  AddedToCollection: Schema.Struct({
    ...common,
    message_set: Schema.Literals([
      "collection",
      "artist",
      "artistban",
      "show",
      "ignoreinrecs",
      "prerelease",
    ]),
    message_item_uri: uri,
  }),
  RemovedFromCollection: Schema.Struct({
    ...common,
    message_set: Schema.Literals([
      "collection",
      "artist",
      "artistban",
      "show",
      "ignoreinrecs",
      "prerelease",
    ]),
    message_item_uri: uri,
  }),
  AddedToPlaylist: Schema.Struct({
    ...common,
    message_playlist_uri: uri,
    message_item_uri: uri,
  }),
  RemovedFromPlaylist: Schema.Struct({
    ...common,
    message_playlist_uri: uri,
    message_item_uri: uri,
  }),
};

function unzip(...args: Array<string>): string {
  const result = spawnSync(["/usr/bin/unzip", ...args], { maxBuffer: 128 * 1024 * 1024 });
  if (result.exitCode !== 0) {
    throw new Error("Cannot read discovery archive");
  }
  return result.stdout.toString();
}

export function importDiscovery(archive: string, database: string) {
  if (!existsSync(database)) {
    throw new Error("Existing database required");
  }
  const entries = unzip("-Z1", archive).split("\n").filter(Boolean);
  const records: Array<{ id: string; kind: string; timestamp: string; data: string }> = [];
  const counts: Record<string, number> = {};
  for (const name of names) {
    const pattern = new RegExp(`^Spotify Technical Log Information/${name}(?:_\\d+)?\\.json$`);
    const files = entries.filter((entry) => pattern.test(entry)).sort();
    if (!files.length || new Set(files).size !== files.length) {
      throw new Error(`Missing or duplicated ${name} files`);
    }
    counts[name] = 0;
    for (const file of files) {
      let rows: unknown;
      try {
        rows = JSON.parse(unzip("-p", archive, file));
      } catch {
        throw new Error(`Invalid ${name} input`);
      }
      if (!Array.isArray(rows)) {
        throw new Error(`Invalid ${name} input`);
      }
      for (const [index, row] of rows.entries()) {
        let clean: { readonly timestamp_utc: string };
        try {
          clean = Schema.decodeUnknownSync(schemas[name])(row);
        } catch {
          throw new Error(`Invalid ${name} record at index ${index}`);
        }
        if (!Number.isFinite(Date.parse(clean.timestamp_utc))) {
          throw new Error(`Invalid ${name} timestamp at index ${index}`);
        }
        const data = JSON.stringify(clean);
        const id = new CryptoHasher("sha256").update(`${file}\0${index}\0${data}`).digest("hex");
        records.push({ id, kind: name, timestamp: clean.timestamp_utc, data });
        counts[name]++;
      }
    }
  }
  const db = new Database(database, { create: false });
  try {
    db.exec("BEGIN IMMEDIATE");
    try {
      if (
        db.query("SELECT name FROM sqlite_master WHERE name = ?").get("spotify_discovery_events")
      ) {
        throw new Error("Discovery table already exists");
      }
      db.exec(
        "CREATE TABLE spotify_discovery_events (id TEXT PRIMARY KEY, kind TEXT NOT NULL, timestamp_utc TEXT NOT NULL, data_json TEXT NOT NULL)",
      );
      const insert = db.query("INSERT INTO spotify_discovery_events VALUES (?, ?, ?, ?)");
      for (const record of records) {
        insert.run(record.id, record.kind, record.timestamp, record.data);
      }
      const actual = db
        .query("SELECT kind, count(*) AS count FROM spotify_discovery_events GROUP BY kind")
        .all();
      const verified = Schema.decodeUnknownSync(
        Schema.Array(Schema.Struct({ kind: Schema.String, count: Schema.Number })),
      )(actual);
      if (
        verified.length !== names.length ||
        verified.some((row) => counts[row.kind] !== row.count)
      ) {
        throw new Error("Discovery counts do not reconcile");
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } finally {
    db.close();
  }
  return counts;
}

if (import.meta.main) {
  const archive = process.argv[2];
  if (!archive) {
    throw new Error("Usage: bun discovery.ts archive.zip [existing-database]");
  }
  console.log(
    JSON.stringify(
      importDiscovery(
        archive,
        process.argv[3] ?? join(homedir(), ".local/share/spotify-guidefari/listening.sqlite"),
      ),
    ),
  );
}
