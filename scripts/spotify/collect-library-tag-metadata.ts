import { Effect, Schema } from "effect";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { musicBrainzClient } from "../../packages/spotify-api/musicbrainz";
import { normalizeMusicName } from "../../packages/spotify-api/music-matching";

const root = ".cache/library-tags";
const queue = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      name: Schema.NonEmptyString,
      entries: Schema.Int,
    }),
  ),
)(await Bun.file(`${root}/missing-artists.json`).json());
const client = musicBrainzClient(".cache/music-enrichment/providers");
const stateFile = `${root}/resolved-names.json`;
const state = Bun.file(stateFile);
const done = new Set(
  (await state.exists())
    ? Schema.decodeUnknownSync(Schema.Array(Schema.String))(await state.json())
    : [],
);
const limit = Schema.decodeUnknownSync(
  Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1000 })),
)(Number(process.argv[2] ?? "100"));
const pending = queue.filter(
  (row) => !done.has(row.name) && !/^(?:various artists|unknown|unknown artist)$/i.test(row.name),
);
await mkdir(root, { recursive: true, mode: 0o700 });
let failures = 0;
let processed = 0;
for (let offset = 0; offset < Math.min(pending.length, limit * 8); offset += 8) {
  const names = pending.slice(offset, offset + 8).map((row) => row.name);
  const result = await Effect.runPromise(client.ids(names, "name").pipe(Effect.result));
  if (result._tag === "Failure") {
    failures += 1;
    console.log(
      JSON.stringify({ phase: "identifier-lookup", processed, consecutiveFailures: failures }),
    );
    if (failures >= 2) {
      throw new Error("Independent metadata lookup unavailable; progress preserved");
    }
    continue;
  }
  failures = 0;
  for (const name of names) {
    done.add(name);
  }
  processed += names.length;
  await writeFile(`${stateFile}.next`, JSON.stringify([...done]), { mode: 0o600 });
  await rename(`${stateFile}.next`, stateFile);
  console.log(
    JSON.stringify({
      phase: "identifier-lookup",
      processed,
      remaining: pending.length - processed,
      facts: result.success.length,
    }),
  );
}
console.log(
  JSON.stringify({
    phase: "identifiers-complete",
    processed,
    remaining: pending.length - processed,
  }),
);
const all = await Effect.runPromise(client.cachedIds());
const names = new Set(queue.map((row) => normalizeMusicName(row.name)));
const ids = new Set(
  all.flatMap((row) =>
    names.has(normalizeMusicName(row.key.value)) && row.mbid ? [row.mbid.value] : [],
  ),
);
let fetched = 0;
for (const id of ids) {
  const result = await Effect.runPromise(client.artist(id).pipe(Effect.result));
  if (result._tag === "Failure") {
    failures += 1;
    if (failures >= 2) {
      throw new Error("Artist genre lookup unavailable; prior responses and progress preserved");
    }
    continue;
  }
  failures = 0;
  fetched += 1;
  if (fetched % 20 === 0) {
    console.log(JSON.stringify({ phase: "artist-genres", fetched, total: ids.size }));
  }
}
console.log(JSON.stringify({ phase: "genres-complete", fetched, total: ids.size }));
