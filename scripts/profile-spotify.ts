import { argv } from "bun";
import { Schema } from "effect";
import { fingerprint, historyFiles } from "./spotify/archive";

const archive = argv[2];
if (!archive) {
  throw new Error("Usage: bun scripts/profile-spotify.ts /path/to/history.zip");
}

const decode = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown));
let files = 0;
const fields = new Map<string, Map<string, number>>();
const seen = new Set<string>();
let events = 0;
let negativeDurations = 0;
let invalidDates = 0;
for (const { records } of historyFiles(archive)) {
  files++;
  for (const input of records) {
    const row = decode(input);
    events++;
    seen.add(fingerprint(input));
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
  files,
  events,
  duplicates: events - seen.size,
  negativeDurations,
  invalidDates,
});
for (const [field, counts] of fields) {
  const present = [...counts.values()].reduce((sum, count) => sum + count, 0);
  console.log(field, { ...Object.fromEntries(counts), missing: events - present });
}
