import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { explorer } from "../../packages/spotify-api/explore";

it("filters before ranking and shares only unambiguous album covers", () => {
  const dir = mkdtempSync(join(tmpdir(), "covers-"));
  const history = join(dir, "history.sqlite");
  const cache = join(dir, "cache.sqlite");
  try {
    const db = new Database(history);
    db.exec(`CREATE TABLE spotify_listening_events(uri,title,artist,album,ended_at,ms_played,kind);
      CREATE TABLE spotify_recent_plays(uri,title,artist,album,played_at);
      INSERT INTO spotify_listening_events VALUES
      ('1','Opening','A','LP','2020-01-01',1000,'track'),
      ('2','Other','A','LP','2020-03-01',1000,'track'),
      ('2','Other','A','LP','2020-04-01',1000,'track'),
      ('3','Ending','B','LP','2020-02-01',1000,'track'),
      ('4','Intro','B','LP','2021-01-01',1000,'track'),
      ('5','Theme','B','LP','2021-02-01',1000,'track');
      INSERT INTO spotify_recent_plays VALUES ('6','New','C','EP','2026-01-01')`);
    db.close();
    const media = new Database(cache);
    media.exec(`CREATE TABLE media_items(uri,image_url,kind);
      INSERT INTO media_items VALUES ('1','https://i.scdn.co/image/abc','track'),
      ('4','https://i.scdn.co/image/bbb','track'),('5','https://i.scdn.co/image/ccc','track')`);
    media.close();
    const catalog = explorer(history, cache);
    try {
      const tracks = catalog.search(new URLSearchParams("year=2020"))?.items;
      expect(tracks).toHaveLength(3);
      expect(tracks?.[0]).toMatchObject({
        title: "Other",
        events: 2,
        artwork: "https://i.scdn.co/image/abc",
      });
      expect(tracks?.[1]).toMatchObject({ title: "Ending", artwork: null });
      expect(catalog.search(new URLSearchParams("sort=recent"))?.items[0]?.title).toBe("New");
      expect(catalog.search(new URLSearchParams("q=OTHER&year=2021"))?.items).toEqual([]);
      expect(catalog.albumArt("A", "LP")).toBe("https://i.scdn.co/image/abc");
      expect(catalog.albumArt("B", "LP")).toBeNull();
    } finally {
      catalog.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("finds repeats in the selected year's last month and excludes recently revisited favorites", () => {
  const dir = mkdtempSync(join(tmpdir(), "rediscover-"));
  const history = join(dir, "history.sqlite");
  try {
    const db = new Database(history);
    db.exec(`CREATE TABLE spotify_listening_events(uri,title,artist,album,ended_at,ms_played,kind);
      CREATE TABLE spotify_recent_plays(uri,title,artist,album,played_at);
      INSERT INTO spotify_listening_events
        SELECT name,name,'A','LP',day,45000,'track'
        FROM (SELECT 'Forgotten' name UNION SELECT 'Revisited')
        CROSS JOIN (SELECT '2020-03-01' day UNION SELECT '2020-12-10' UNION SELECT '2020-12-30');
      INSERT INTO spotify_recent_plays VALUES ('Revisited','Revisited','A','LP',datetime('now'));`);
    db.close();
    const catalog = explorer(history, join(dir, "missing"));
    try {
      const repeats = catalog.search(new URLSearchParams("sort=repeat&year=2020"));
      expect(repeats?.items.map((item) => item.events)).toEqual([2, 2]);
      const old = catalog.search(new URLSearchParams("sort=rediscover&year=2020"));
      expect(old?.items.map((item) => item.title)).toEqual(["Forgotten"]);
    } finally {
      catalog.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
