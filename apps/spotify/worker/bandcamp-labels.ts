import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Schema } from "effect";
import { BandcampEvidence, BandcampUrl } from "../shared/bandcamp-labels";
import { CreditSource } from "../shared/labels";
import type { LabelLibrary } from "../shared/labels";
import { listeningVisibility } from "./listening-visibility";
import type { Store } from "./poll";
import { visible } from "./recording-directory";

export const bandcampLabelsKey = "bandcamp:labels:v1";
const decode = Schema.decodeUnknownSync(Schema.fromJsonString(BandcampEvidence));
const libraryRows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      title: Schema.String,
      artist: Schema.String,
      album: Schema.String,
      url: BandcampUrl,
    }),
  ),
);

export async function bandcampLabels(
  store: Store,
  db: D1Database | undefined,
): Promise<(typeof LabelLibrary.Type)["items"]> {
  const raw = await store.get(bandcampLabelsKey);
  if (raw === null) {
    return [];
  }
  const evidence = decode(raw);
  if (new Set(evidence.rows.map((row) => row.url)).size !== evidence.rows.length) {
    throw new Error("Duplicate Bandcamp evidence URL");
  }
  if (!db) {
    throw new Error("Bandcamp library unavailable");
  }
  const [hidden, result] = await Promise.all([
    Effect.runPromise(listeningVisibility(store)),
    db
      .prepare(`SELECT title,artist,album,url FROM library_entries
        WHERE account_id=(SELECT account_id FROM history_sync WHERE source='spotify')
        AND service='bandcamp' AND url IN (SELECT value FROM json_each(?))`)
      .bind(JSON.stringify(evidence.rows.map((row) => row.url)))
      .all(),
  ]);
  const credits = new Map(
    evidence.rows
      .filter((row) => row.status === "label")
      .map((row) => [
        row.url,
        { label: row.label, source: Schema.decodeUnknownSync(CreditSource)(row.source) },
      ]),
  );
  const items = new Map<string, (typeof LabelLibrary.Type)["items"][number]>();
  for (const row of libraryRows(result.results)) {
    const credit = credits.get(row.url);
    if (!credit || !visible({ ...row, id: row.url, image: null }, hidden)) {
      continue;
    }
    items.set(row.url, { ...row, release: row.url, ...credit, image: null });
  }
  return [...items.values()];
}
