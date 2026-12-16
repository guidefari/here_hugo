import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { importPrepared } from "./import";

test("imports provenance and library atomically and is repeatable", () => {
  const directory = mkdtempSync(join(tmpdir(), "spotify-import-test-"));
  const database = join(directory, "test.sqlite");
  const id = "a".repeat(64);
  const event = {
    id,
    source: "Streaming_History_Audio_2020.json:0",
    media: "audio",
    endedAt: "2020-01-01T00:00:00.000Z",
    msPlayed: 0,
    privateSession: null,
    offline: false,
    offlineTimestamp: null,
    skipped: null,
    shuffle: null,
    platform: null,
    country: null,
    reasonStart: null,
    reasonEnd: null,
    kind: "track",
    uri: "spotify:track:test",
    title: null,
    artist: null,
    album: null,
    show: null,
  };
  const manifest = {
    archiveSha256: "b".repeat(64),
    history: {
      input: 2,
      track: 1,
      episode: 0,
      duplicates: 1,
      private: 0,
      unknownPrivacy: 1,
      zeroMs: 1,
    },
    library: { counts: { tracks: 1, albums: 0, artists: 0, playlists: 0 } },
  };
  try {
    writeFileSync(join(directory, "manifest.json"), JSON.stringify(manifest));
    writeFileSync(join(directory, "history.ndjson"), JSON.stringify(event));
    writeFileSync(
      join(directory, "duplicates.ndjson"),
      JSON.stringify({ id, source: "Streaming_History_Video_2020.json:0", original: event.source }),
    );
    writeFileSync(
      join(directory, "tracks.ndjson"),
      JSON.stringify({ id: "track-id", title: "example" }),
    );
    for (const kind of ["albums", "artists", "playlists"]) {
      writeFileSync(join(directory, `${kind}.ndjson`), "");
    }
    importPrepared(directory, database);
    importPrepared(directory, database);
    const db = new Database(database, { readonly: true });
    try {
      expect(db.query("SELECT private_session FROM spotify_listening_events").get()).toEqual({
        private_session: null,
      });
      expect(db.query("SELECT count(*) AS count FROM spotify_listening_sources").get()).toEqual({
        count: 2,
      });
      expect(
        db
          .query(
            "SELECT media, original_source FROM spotify_listening_sources WHERE original_source IS NOT NULL",
          )
          .get(),
      ).toEqual({ media: "video", original_source: event.source });
      expect(db.query("SELECT count(*) AS count FROM spotify_library_items").get()).toEqual({
        count: 1,
      });
      expect(db.query("SELECT count(*) AS count FROM spotify_imports").get()).toEqual({ count: 1 });
    } finally {
      db.close();
    }
    writeFileSync(
      join(directory, "manifest.json"),
      JSON.stringify({ ...manifest, history: { ...manifest.history, input: 3 } }),
    );
    expect(() => importPrepared(directory, database)).toThrow("History totals do not reconcile");
    const verified = new Database(database, { readonly: true });
    try {
      expect(verified.query("SELECT count(*) AS count FROM spotify_imports").get()).toEqual({
        count: 1,
      });
    } finally {
      verified.close();
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
