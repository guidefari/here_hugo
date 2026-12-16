import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { reconcile } from "./reconcile";

it("links only unambiguous starts and rolls back incomplete snapshots", () => {
  const dir = mkdtempSync(join(tmpdir(), "scrobbles-"));
  const source = join(dir, "source.sqlite");
  const incoming = new Database(source);
  const db = new Database(":memory:");
  try {
    incoming.exec(`CREATE TABLE lastfm_scrobbles(page,position,artist,track,cover,timestamp_unix,timestamp_precision);
      INSERT INTO lastfm_scrobbles VALUES
        (1,0,'A','Track',NULL,100,'second'), (1,1,'A','Track',NULL,200,'second'),
        (1,2,'A','Track',NULL,202,'second'), (1,3,'A','Other',NULL,100,'second')`);
    db.exec(`CREATE TABLE spotify_listening_events(id TEXT PRIMARY KEY,artist,title,kind,ended_at,ms_played,offline);
      INSERT INTO spotify_listening_events VALUES
        ('one','a','Track','track',datetime(341,'unixepoch'),240000,0),
        ('two','a','Track','track',datetime(440,'unixepoch'),240000,0)`);
    expect(() => reconcile(db, source, 5)).toThrow("Incomplete");
    expect(
      db.query("SELECT name FROM sqlite_master WHERE name='lastfm_scrobbles'").get(),
    ).toBeNull();
    const result = reconcile(db, source, 4);
    expect(result).toMatchObject({ scrobbles: 4, linked: 1 });
    expect(reconcile(db, source, 4)).toEqual(result);
    expect(db.query("SELECT position,event_id FROM lastfm_spotify_matches").all()).toEqual([
      { position: 0, event_id: "one" },
    ]);
  } finally {
    incoming.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
