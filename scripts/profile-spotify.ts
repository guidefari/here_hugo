import { argv, CryptoHasher, spawnSync } from "bun";
import { Schema } from "effect";

const archive = argv[2];
if (!archive) {
  throw new Error("Usage: bun scripts/profile-spotify.ts /path/to/history.zip");
}

function unzip(...args: Array<string>) {
  const result = spawnSync(["/usr/bin/unzip", ...args], { maxBuffer: 64 * 1024 * 1024 });
  if (result.exitCode !== 0) {
    throw new Error("Cannot read Spotify archive");
  }
  return result.stdout.toString();
}

const decode = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown));
const files = unzip("-Z1", archive)
  .split("\n")
  .filter((name) =>
    /^Spotify Extended Streaming History\/Streaming_History_(Audio|Video)_\d{4}(_\d+)?\.json$/.test(
      name,
    ),
  );
if (!files.length || new Set(files).size !== files.length) {
  throw new Error("Unexpected history ZIP");
}

const fields = new Map<string, Map<string, number>>();
const seen = new Set<string>();
let events = 0;
let negativeDurations = 0;
let invalidDates = 0;
for (const file of files) {
  const rows: unknown = JSON.parse(unzip("-p", archive, file));
  if (!Array.isArray(rows)) {
    throw new Error("Expected a history array");
  }
  for (const input of rows) {
    const row = decode(input);
    events++;
    seen.add(new CryptoHasher("sha256").update(JSON.stringify(row)).digest("hex"));
    if (typeof row.ms_played === "number" && row.ms_played < 0) {
      negativeDurations++;
    }
    if (typeof row.ts !== "string" || !Number.isFinite(Date.parse(row.ts))) {
      invalidDates++;
    }
    for (const [field, value] of Object.entries(row)) {
      const counts = fields.get(field) ?? new Map<string, number>();
      const kind = value === null ? "null" : typeof value;
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
      fields.set(field, counts);
    }
  }
}

console.log({
  files: files.length,
  events,
  duplicates: events - seen.size,
  negativeDurations,
  invalidDates,
});
for (const [field, counts] of fields) {
  const present = [...counts.values()].reduce((sum, count) => sum + count, 0);
  console.log(field, { ...Object.fromEntries(counts), missing: events - present });
}
