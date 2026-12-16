import { Database } from "bun:sqlite";
import { Schema } from "effect";
import { chmodSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const Row = Schema.Struct({
  artist: Schema.String,
  track: Schema.String,
  cover: Schema.NullOr(Schema.String),
  timestamp: Schema.String,
});
const Page = Schema.Struct({
  status: Schema.Number,
  page: Schema.Number,
  totalPages: Schema.Number,
  rows: Schema.Array(Row),
});
const decodePage = Schema.decodeUnknownSync(Page);
const inputTab = process.argv[2];
if (!inputTab || !/^\d+$/.test(inputTab)) {
  throw new Error("Usage: bun lastfm-export.ts <Last.fm browser tab ID>");
}
const tab: string = inputTab;

const root = join(homedir(), ".local/share/spotify-guidefari/lastfm");
mkdirSync(root, { recursive: true, mode: 0o700 });
chmodSync(root, 0o700);
process.umask(0o077);
const db = new Database(join(root, "lastfm.sqlite"), { create: true, strict: true });
db.exec(`CREATE TABLE IF NOT EXISTS lastfm_scrobbles (
  page INTEGER NOT NULL,
  position INTEGER NOT NULL,
  artist TEXT NOT NULL,
  track TEXT NOT NULL,
  cover TEXT,
  timestamp_unix INTEGER NOT NULL,
  timestamp_precision TEXT NOT NULL,
  PRIMARY KEY (page, position)
)`);

const pageExpression = (page: number) => `(async () => {
  const response = await fetch("/user/Txndai/library?page=${page}", {credentials:"same-origin"});
  if (!response.ok) return {status:response.status,page:${page},totalPages:0,rows:[]};
  const doc = new DOMParser().parseFromString(await response.text(), "text/html");
  const links = [...doc.querySelectorAll(".pagination a[href]")].map(a => Number(new URL(a.href, location.origin).searchParams.get("page"))).filter(Number.isFinite);
  const current = doc.querySelector(".pagination .pagination-page-current");
  const totalPages = Math.max(${page}, ...links);
  const rows = [...doc.querySelectorAll("tr.chartlist-row")].map(row => ({
    artist: row.querySelector(".chartlist-artist a")?.textContent?.trim() ?? "",
    track: row.querySelector(".chartlist-name a")?.textContent?.trim() ?? "",
    cover: row.querySelector(".chartlist-image img")?.getAttribute("alt") ?? null,
    timestamp: row.querySelector('input[name="timestamp"]')?.value ?? ""
  }));
  return {status:response.status,page:current ? Number(current.textContent.trim()) : ${page},totalPages,rows};
})()`;

async function getPage(page: number) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const command = Bun.spawn(
      [
        "/Users/guidefari/.local/bin/browse",
        "eval",
        "--tab",
        tab,
        "--expression",
        pageExpression(page),
        "--timeout",
        "30000",
      ],
      { stdout: "pipe", stderr: "pipe" },
    );
    const [stdout, stderr, exit] = await Promise.all([
      new Response(command.stdout).text(),
      new Response(command.stderr).text(),
      command.exited,
    ]);
    if (exit === 0) {
      try {
        const result = decodePage(JSON.parse(stdout));
        if (result.status === 200 && result.page === page && result.rows.length > 0) {
          return result;
        }
        console.error(`Page ${page}: unexpected status or content (${result.status})`);
      } catch {
        console.error(`Page ${page}: invalid browser response`);
      }
    } else {
      console.error(
        `Page ${page}: browser command failed (exit ${exit}, ${stderr.length} diagnostic bytes)`,
      );
    }
    await Bun.sleep(Math.min(60_000, 2000 * 2 ** attempt));
  }
  throw new Error(`Page ${page} failed after retries; rerun with the same browser tab`);
}

const insert = db.query(
  "INSERT INTO lastfm_scrobbles (page, position, artist, track, cover, timestamp_unix, timestamp_precision) VALUES (?, ?, ?, ?, ?, ?, 'second')",
);
const save = db.transaction((page: number, rows: ReadonlyArray<Schema.Schema.Type<typeof Row>>) => {
  rows.forEach((row, position) => {
    const timestamp = Number(row.timestamp);
    if (
      !row.artist ||
      !row.track ||
      !/^\d+$/.test(row.timestamp) ||
      !Number.isSafeInteger(timestamp) ||
      timestamp <= 0
    ) {
      throw new Error(`Invalid scrobble at page ${page}, position ${position}`);
    }
    insert.run(page, position, row.artist, row.track, row.cover, timestamp);
  });
});
const stats = db.query(
  "SELECT COUNT(*) AS count, MIN(timestamp_unix) AS oldest, MAX(timestamp_unix) AS newest, MAX(page) AS last_page FROM lastfm_scrobbles",
);
const firstStored = db
  .query(
    "SELECT timestamp_unix, artist, track FROM lastfm_scrobbles WHERE page = 1 AND position = 0",
  )
  .get();
const first = await getPage(1);
if (first.totalPages !== 873 || first.rows.length !== 50) {
  throw new Error(
    `Unexpected initial pagination: ${first.totalPages} pages, ${first.rows.length} rows`,
  );
}
if (firstStored) {
  const Stored = Schema.Struct({
    timestamp_unix: Schema.Number,
    artist: Schema.String,
    track: Schema.String,
  });
  const old = Schema.decodeUnknownSync(Stored)(firstStored);
  const current = first.rows[0];
  if (
    !current ||
    old.timestamp_unix !== Number(current.timestamp) ||
    old.artist !== current.artist ||
    old.track !== current.track
  ) {
    throw new Error(
      "The newest scrobble changed since the checkpoint; refusing unsafe page-offset resume",
    );
  }
}
const pages = db
  .query("SELECT page, COUNT(*) AS count FROM lastfm_scrobbles GROUP BY page ORDER BY page")
  .all();
const Existing = Schema.Array(Schema.Struct({ page: Schema.Number, count: Schema.Number }));
const existing = Schema.decodeUnknownSync(Existing)(pages);
for (const [index, entry] of existing.entries()) {
  if (entry.page !== index + 1 || entry.count !== (entry.page === 873 ? 30 : 50)) {
    throw new Error(`Invalid checkpoint at page ${entry.page}`);
  }
}
for (let page = existing.length + 1; page <= 873; page++) {
  if (page > 1) {
    await Bun.sleep(1500);
  }
  const result = page === 1 ? first : await getPage(page);
  const expected = page === 873 ? 30 : 50;
  if (result.totalPages !== 873 || result.rows.length !== expected) {
    throw new Error(
      `Page ${page}: pagination changed or expected ${expected} rows, received ${result.rows.length}`,
    );
  }
  save(page, result.rows);
  if (page % 25 === 0 || page === 873) {
    console.log(JSON.stringify({ page, totalPages: 873, stats: stats.get() }));
  }
}
const finalFirst = await getPage(1);
await Bun.sleep(1500);
const finalLast = await getPage(873);
const firstRow = finalFirst.rows[0];
const lastRow = finalLast.rows.at(-1);
const Boundary = Schema.Struct({
  timestamp_unix: Schema.Number,
  artist: Schema.String,
  track: Schema.String,
});
const storedFirst = Schema.decodeUnknownSync(Boundary)(
  db
    .query(
      "SELECT timestamp_unix, artist, track FROM lastfm_scrobbles WHERE page = 1 AND position = 0",
    )
    .get(),
);
const storedLast = Schema.decodeUnknownSync(Boundary)(
  db
    .query(
      "SELECT timestamp_unix, artist, track FROM lastfm_scrobbles WHERE page = 873 AND position = 29",
    )
    .get(),
);
const matches = (
  stored: Schema.Schema.Type<typeof Boundary>,
  row: Schema.Schema.Type<typeof Row> | undefined,
) =>
  row !== undefined &&
  stored.timestamp_unix === Number(row.timestamp) &&
  stored.artist === row.artist &&
  stored.track === row.track;
const totals = Schema.decodeUnknownSync(
  Schema.Struct({
    count: Schema.Number,
    oldest: Schema.Number,
    newest: Schema.Number,
    last_page: Schema.Number,
  }),
)(stats.get());
if (
  totals.count !== 43_630 ||
  !matches(storedFirst, firstRow) ||
  !matches(storedLast, lastRow) ||
  totals.newest !== storedFirst.timestamp_unix ||
  totals.oldest !== storedLast.timestamp_unix
) {
  throw new Error("Final total or oldest/newest boundary verification failed");
}
console.log(
  JSON.stringify({ complete: true, expected: 43_630, stats: totals, boundaryVerified: true }),
);
db.close();
