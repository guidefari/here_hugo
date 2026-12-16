import { Database } from "bun:sqlite";
import { homedir } from "node:os";
import { join } from "node:path";

const home = homedir();
const base = join(home, ".local/share/spotify-guidefari/supplement");
const tokenFile = join(home, "Library/Application Support/spotuify/auth/spotify/token.json");
const db = new Database(join(base, "supplement.sqlite"));
db.exec("PRAGMA busy_timeout=5000");
db.exec(`
  CREATE TABLE IF NOT EXISTS spotify_api_pages (
    resource TEXT NOT NULL,
    offset INTEGER NOT NULL,
    total INTEGER NOT NULL,
    fetched_at TEXT NOT NULL,
    response_json TEXT NOT NULL,
    PRIMARY KEY (resource, offset)
  );
  CREATE TABLE IF NOT EXISTS spotify_api_failures (
    resource TEXT PRIMARY KEY,
    message TEXT NOT NULL,
    observed_at TEXT NOT NULL
  );
`);

type SpotifyPage = {
  items: Array<unknown>;
  total: number;
};

async function get(path: string): Promise<SpotifyPage> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const token: unknown = await Bun.file(tokenFile).json();
    if (
      !token ||
      typeof token !== "object" ||
      !("access_token" in token) ||
      typeof token.access_token !== "string"
    ) {
      throw new Error("Spotify access token unavailable");
    }
    const response = await fetch(`https://api.spotify.com/v1${path}`, {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    if (response.status === 429) {
      const delay = Number(response.headers.get("retry-after") ?? 5);
      await Bun.sleep(Math.max(1, delay) * 1000);
      continue;
    }
    if (!response.ok) {
      throw new Error(`Spotify HTTP ${response.status} for ${path.split("?")[0]}`);
    }
    const page: unknown = await response.json();
    if (
      !page ||
      typeof page !== "object" ||
      !("items" in page) ||
      !Array.isArray(page.items) ||
      !("total" in page) ||
      typeof page.total !== "number"
    ) {
      throw new Error("Invalid Spotify page");
    }
    return { ...page, items: page.items, total: page.total };
  }
  throw new Error("Spotify rate limit persisted");
}

async function pages(resource: string, endpoint: string): Promise<void> {
  let offset = 0;
  let total: number;
  let initialTotal: number | undefined;
  do {
    const page = await get(`${endpoint}?limit=50&offset=${offset}`);
    total = page.total;
    if (initialTotal !== undefined && total !== initialTotal) {
      throw new Error(`Total changed for ${resource}`);
    }
    initialTotal = total;
    db.query("INSERT OR REPLACE INTO spotify_api_pages VALUES (?, ?, ?, ?, ?)").run(
      resource,
      offset,
      total,
      new Date().toISOString(),
      JSON.stringify(page),
    );
    console.log(`${resource}: ${offset + page.items.length}/${total}`);
    if (page.items.length === 0 && offset < total) {
      throw new Error(`Incomplete page for ${resource}`);
    }
    if (page.items.length === 0) {
      break;
    }
    offset += page.items.length;
  } while (offset < total);
  db.query("DELETE FROM spotify_api_pages WHERE resource = ? AND offset >= ? AND offset > 0").run(
    resource,
    total,
  );
}

async function playlistItems(): Promise<void> {
  const rows = db
    .query<{ response_json: string }, []>(
      "SELECT response_json FROM spotify_api_pages WHERE resource = 'playlists' ORDER BY offset",
    )
    .all();
  if (rows.length === 0) {
    throw new Error("Fetch playlist listing first");
  }
  const playlists = new Map<string, string>();
  let listed = 0;
  let expected = -1;
  for (const row of rows) {
    const page: unknown = JSON.parse(row.response_json);
    if (
      !page ||
      typeof page !== "object" ||
      !("items" in page) ||
      !Array.isArray(page.items) ||
      !("total" in page) ||
      typeof page.total !== "number"
    ) {
      throw new Error("Invalid stored playlist page");
    }
    if (expected !== -1 && expected !== page.total) {
      throw new Error("Playlist total changed during fetch");
    }
    expected = page.total;
    listed += page.items.length;
    const entries: ReadonlyArray<unknown> = page.items;
    for (const item of entries) {
      if (
        item &&
        typeof item === "object" &&
        "id" in item &&
        typeof item.id === "string" &&
        /^[A-Za-z0-9]+$/.test(item.id)
      ) {
        const snapshot =
          "snapshot_id" in item && typeof item.snapshot_id === "string" ? item.snapshot_id : "";
        if (playlists.has(item.id) && playlists.get(item.id) !== snapshot) {
          throw new Error("Playlist version changed during fetch");
        }
        playlists.set(item.id, snapshot);
      } else {
        throw new Error("Playlist listing contains an invalid ID");
      }
    }
  }
  if (listed !== expected) {
    throw new Error(`Incomplete playlist listing: ${listed}/${expected}`);
  }
  for (const [id, snapshot] of playlists) {
    const resource = `playlist:${id}`;
    const cached = db
      .query<{ complete: number }, [string, string]>(`
      SELECT COUNT(*) AS complete
      FROM playlists p
      WHERE p.id = ? AND p.snapshot_id = ? AND p.tracks_accessible = 1 AND p.tracks_total = (
        SELECT COUNT(*) FROM playlist_items i
        WHERE i.playlist_id = p.id AND i.snapshot_id_at_fetch = p.snapshot_id
      )
    `)
      .get(`spotify:playlist:${id}`, snapshot);
    if (snapshot && cached?.complete === 1) {
      console.log(`${resource}: complete matching cache`);
      continue;
    }
    try {
      await pages(resource, `/playlists/${id}/tracks`);
      db.query("DELETE FROM spotify_api_failures WHERE resource = ?").run(resource);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Spotify fetch failed";
      db.query("INSERT OR REPLACE INTO spotify_api_failures VALUES (?, ?, ?)").run(
        resource,
        message,
        new Date().toISOString(),
      );
      console.error(`${resource}: ${message}`);
      if (message.includes("HTTP 401") || message.includes("rate limit")) {
        throw error;
      }
    }
  }
}

try {
  if (process.argv[2] === "playlist-items") {
    await playlistItems();
  } else if (process.argv[2] === "playlists") {
    await pages("playlists", "/me/playlists");
  } else if (process.argv[2] === "saved-tracks") {
    await pages("saved_tracks", "/me/tracks");
  } else {
    await pages("saved_tracks", "/me/tracks");
    await pages("playlists", "/me/playlists");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Spotify fetch failed");
  process.exitCode = 1;
} finally {
  db.close();
}
