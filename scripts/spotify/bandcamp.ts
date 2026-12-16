import { Database } from "bun:sqlite";
import { Schema } from "effect";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const Item = Schema.Struct({
  id: Schema.String,
  type: Schema.Literals(["album", "track"]),
  title: Schema.String,
  artist: Schema.String,
  url: Schema.NullOr(Schema.String),
});
const Chunk = Schema.Struct({
  page: Schema.String,
  total: Schema.Number,
  rows: Schema.Array(Item),
});
const decodeChunk = Schema.decodeUnknownSync(Chunk);
const tab = process.argv[2];
if (!tab || !/^\d+$/.test(tab)) {
  throw new Error("Usage: bun bandcamp.ts <loaded Bandcamp browser tab ID>");
}

const root = process.env.BANDCAMP_IMPORT_ROOT ?? join(homedir(), ".local/share/spotify-guidefari");
process.umask(0o077);
mkdirSync(root, { recursive: true, mode: 0o700 });
const rows: Array<Schema.Schema.Type<typeof Item>> = [];
for (let offset = 0; offset < 535; offset += 100) {
  const expression = `(() => ({
    page: location.origin + location.pathname,
    total: document.querySelectorAll("#collection-items li.collection-item-container").length,
    rows: [...document.querySelectorAll("#collection-items li.collection-item-container")]
      .slice(${offset}, ${offset + 100}).map(e => {
        const href = e.querySelector(".collection-title-details a.item-link")?.href;
        let url = null;
        if (href) {
          const parsed = new URL(href);
          if (parsed.protocol === "https:" && !parsed.username && !parsed.password &&
              /^\\/(album|track)\\/[^/]+\\/?$/.test(parsed.pathname)) {
            url = parsed.origin + parsed.pathname;
          }
        }
        return {
          id: e.dataset.itemid ?? "",
          type: e.dataset.itemtype ?? "",
          title: e.querySelector(".collection-title-details .collection-item-title")?.childNodes[0]?.textContent?.trim() ?? "",
          artist: e.querySelector(".collection-title-details .collection-item-artist")?.textContent?.trim().replace(/^by /, "") ?? "",
          url
        };
      })
  }))()`;
  const command = Bun.spawn(
    ["/Users/guidefari/.local/bin/browse", "eval", "--tab", tab, "--expression", expression],
    { stdout: "pipe", stderr: "pipe" },
  );
  const [stdout, stderr, exit] = await Promise.all([
    new Response(command.stdout).text(),
    new Response(command.stderr).text(),
    command.exited,
  ]);
  if (exit !== 0) {
    throw new Error(`Browser read failed at ${offset}: ${stderr.length} diagnostic bytes`);
  }
  const chunk = decodeChunk(JSON.parse(stdout));
  if (
    chunk.page !== "https://bandcamp.com/guidefari" ||
    chunk.total !== 535 ||
    chunk.rows.length !== Math.min(100, 535 - offset)
  ) {
    throw new Error(`Incomplete or unexpected collection at ${offset}`);
  }
  rows.push(...chunk.rows);
}
const keys = new Set<string>();
for (const row of rows) {
  if (!/^\d+$/.test(row.id) || !row.title || !row.artist) {
    throw new Error("Invalid collection metadata");
  }
  const key = `${row.type}:${row.id}`;
  if (keys.has(key)) {
    throw new Error(`Duplicate collection ID: ${key}`);
  }
  keys.add(key);
}
const snapshot = join(root, "bandcamp-collection.json");
writeFileSync(snapshot, JSON.stringify(rows, null, 2), { mode: 0o600 });
chmodSync(snapshot, 0o600);
const db = new Database(join(root, "listening.sqlite"), { create: false, readwrite: true });
try {
  db.run("PRAGMA busy_timeout=10000");
  const importCollection = db.transaction(() => {
    db.run(`CREATE TABLE IF NOT EXISTS bandcamp_collection (
      item_type TEXT NOT NULL CHECK (item_type IN ('album', 'track')),
      source_id TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      canonical_url TEXT,
      position INTEGER NOT NULL,
      PRIMARY KEY (item_type, source_id)
    )`);
    db.run("DELETE FROM bandcamp_collection");
    const insert = db.query(
      "INSERT INTO bandcamp_collection (item_type, source_id, title, artist, canonical_url, position) VALUES (?, ?, ?, ?, ?, ?)",
    );
    rows.forEach((row, position) =>
      insert.run(row.type, row.id, row.title, row.artist, row.url, position),
    );
    const counts = Schema.decodeUnknownSync(
      Schema.Struct({ total: Schema.Number, albums: Schema.Number, tracks: Schema.Number }),
    )(
      db
        .query(
          "SELECT count(*) total, count(*) FILTER (WHERE item_type='album') albums, count(*) FILTER (WHERE item_type='track') tracks FROM bandcamp_collection",
        )
        .get(),
    );
    if (counts.total !== rows.length || counts.albums + counts.tracks !== rows.length) {
      throw new Error("Collection verification failed");
    }
    return counts;
  });
  console.log(
    JSON.stringify({
      ...importCollection(),
      missingCanonicalUrls: rows.filter((r) => !r.url).length,
    }),
  );
} finally {
  db.close();
}
