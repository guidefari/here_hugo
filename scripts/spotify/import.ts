import { CryptoHasher } from "bun";
import { Database } from "bun:sqlite";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

interface JsonObject {
  id?: unknown;
  source?: unknown;
  media?: unknown;
  kind?: unknown;
  msPlayed?: unknown;
  privateSession?: unknown;
  offlineTimestamp?: unknown;
  endedAt?: unknown;
  uri?: unknown;
  title?: unknown;
  artist?: unknown;
  album?: unknown;
  show?: unknown;
  offline?: unknown;
  skipped?: unknown;
  shuffle?: unknown;
  platform?: unknown;
  country?: unknown;
  reasonStart?: unknown;
  reasonEnd?: unknown;
  original?: unknown;
  event_id?: unknown;
  data_json?: unknown;
  history?: unknown;
  library?: unknown;
  counts?: unknown;
  archiveSha256?: unknown;
  input?: unknown;
  track?: unknown;
  episode?: unknown;
  duplicates?: unknown;
  private?: unknown;
  unknownPrivacy?: unknown;
  zeroMs?: unknown;
  tracks?: unknown;
  albums?: unknown;
  artists?: unknown;
  playlists?: unknown;
}

function object(value: unknown): JsonObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Expected an object");
  }
  return Object.fromEntries(Object.entries(value));
}

function string(value: unknown): string {
  if (typeof value !== "string" || !value.length) {
    throw new Error("Expected a string");
  }
  return value;
}

function nullableString(value: unknown): string | null {
  if (value === null) {
    return null;
  }
  if (typeof value !== "string") {
    throw new Error("Expected a nullable string");
  }
  return value;
}

function nullableBoolean(value: unknown): number | null {
  if (value === null) {
    return null;
  }
  if (typeof value !== "boolean") {
    throw new Error("Expected a nullable boolean");
  }
  return Number(value);
}

function number(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error("Expected a number");
  }
  return value;
}

function rows(content: string): Array<JsonObject> {
  return content
    .split("\n")
    .filter(Boolean)
    .map((line) => object(JSON.parse(line)));
}

export function importPrepared(directory: string, database: string): void {
  const names = [
    "manifest.json",
    "history.ndjson",
    "duplicates.ndjson",
    "tracks.ndjson",
    "albums.ndjson",
    "artists.ndjson",
    "playlists.ndjson",
  ];
  const files = new Map<string, string>();
  const hash = new CryptoHasher("sha256");
  for (const name of names) {
    const path = join(directory, name);
    const content =
      name === "duplicates.ndjson" && !existsSync(path) ? "" : readFileSync(path, "utf8");
    files.set(name, content);
    hash.update(`${name}\0${Buffer.byteLength(content)}\0`).update(content);
  }
  const file = (name: string) => {
    const content = files.get(name);
    if (content === undefined) {
      throw new Error("Missing prepared file");
    }
    return content;
  };
  const id = hash.digest("hex");
  const manifest = object(JSON.parse(file("manifest.json")));
  const historyCounts = object(manifest.history);
  const library = object(manifest.library);
  const libraryCounts = object(library.counts);
  const archive = string(manifest.archiveSha256);
  if (!/^[a-f0-9]{64}$/.test(archive)) {
    throw new Error("Invalid archive fingerprint");
  }

  mkdirSync(dirname(database), { recursive: true, mode: 0o700 });
  if (!existsSync(database)) {
    closeSync(openSync(database, "wx", 0o600));
  }
  chmodSync(database, 0o600);
  const db = new Database(database);
  try {
    db.exec("PRAGMA foreign_keys = ON");
    db.exec(readFileSync(new URL("./migrations/001_initial.sql", import.meta.url), "utf8"));
    db.exec("BEGIN IMMEDIATE");
    try {
      const existing = db.query("SELECT id FROM spotify_imports WHERE id = ?").get(id);
      if (existing) {
        db.exec("COMMIT");
        return;
      }
      db.query("INSERT INTO spotify_imports VALUES (?, ?, ?)").run(
        id,
        archive,
        file("manifest.json"),
      );
      const insertEvent = db.query(
        "INSERT OR IGNORE INTO spotify_listening_events VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      );
      const findEvent = db.query("SELECT data_json FROM spotify_listening_events WHERE id = ?");
      const insertSource = db.query("INSERT INTO spotify_listening_sources VALUES (?, ?, ?, ?, ?)");
      const findSource = db.query(
        "SELECT event_id, media FROM spotify_listening_sources WHERE import_id = ? AND source = ?",
      );
      const history = rows(file("history.ndjson"));
      const duplicates = rows(file("duplicates.ndjson"));
      let tracks = 0;
      let episodes = 0;
      let privateCount = 0;
      let unknownPrivacy = 0;
      let zeroMs = 0;
      for (const row of history) {
        const eventId = string(row.id);
        const source = string(row.source);
        const media = string(row.media);
        const kind = string(row.kind);
        const ms = number(row.msPlayed);
        if (
          !/^[a-f0-9]{64}$/.test(eventId) ||
          !["audio", "video"].includes(media) ||
          !["track", "episode"].includes(kind) ||
          !Number.isInteger(ms) ||
          ms < 0
        ) {
          throw new Error("Invalid history record");
        }
        const { id: _id, source: _source, media: _media, ...event } = row;
        const data = JSON.stringify(event);
        const privacy = nullableBoolean(row.privateSession);
        const offlineTimestamp =
          row.offlineTimestamp === null ? null : number(row.offlineTimestamp);
        insertEvent.run(
          eventId,
          string(row.endedAt),
          ms,
          kind,
          string(row.uri),
          nullableString(row.title),
          nullableString(row.artist),
          nullableString(row.album),
          nullableString(row.show),
          privacy,
          nullableBoolean(row.offline),
          offlineTimestamp,
          nullableBoolean(row.skipped),
          nullableBoolean(row.shuffle),
          nullableString(row.platform),
          nullableString(row.country),
          nullableString(row.reasonStart),
          nullableString(row.reasonEnd),
          data,
        );
        const stored = object(findEvent.get(eventId));
        if (stored.data_json !== data) {
          throw new Error("Conflicting event fingerprint");
        }
        insertSource.run(id, source, eventId, media, null);
        if (kind === "track") {
          tracks++;
        } else {
          episodes++;
        }
        if (privacy === 1) {
          privateCount++;
        }
        if (privacy === null) {
          unknownPrivacy++;
        }
        if (ms === 0) {
          zeroMs++;
        }
      }
      for (const row of duplicates) {
        const original = string(row.original);
        const eventId = string(row.id);
        const source = object(findSource.get(id, original));
        if (source.event_id !== eventId) {
          throw new Error("Invalid duplicate provenance");
        }
        const duplicateSource = string(row.source);
        const media = duplicateSource.includes("_Video_") ? "video" : "audio";
        insertSource.run(id, duplicateSource, eventId, media, original);
      }
      if (
        history.length + duplicates.length !== number(historyCounts.input) ||
        tracks !== number(historyCounts.track) ||
        episodes !== number(historyCounts.episode) ||
        duplicates.length !== number(historyCounts.duplicates) ||
        privateCount !== number(historyCounts.private) ||
        unknownPrivacy !== number(historyCounts.unknownPrivacy) ||
        zeroMs !== number(historyCounts.zeroMs)
      ) {
        throw new Error("History totals do not reconcile");
      }
      const insertItem = db.query("INSERT INTO spotify_library_items VALUES (?, ?, ?, ?, ?)");
      for (const kind of ["tracks", "albums", "artists", "playlists"] as const) {
        const items = rows(file(`${kind}.ndjson`));
        if (items.length !== number(libraryCounts[kind])) {
          throw new Error("Library totals do not reconcile");
        }
        for (const [index, item] of items.entries()) {
          insertItem.run(id, kind, index, string(item.id), JSON.stringify(item));
        }
      }
      db.exec("COMMIT");
      console.log(
        JSON.stringify({ imported: true, events: history.length, duplicates: duplicates.length }),
      );
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } finally {
    db.close();
  }
}

if (import.meta.main) {
  const directory = process.argv[2];
  if (!directory) {
    throw new Error("Usage: bun import.ts prepared-directory [database]");
  }
  importPrepared(
    directory,
    process.argv[3] ?? join(homedir(), ".local/share/spotify-guidefari/listening.sqlite"),
  );
}
