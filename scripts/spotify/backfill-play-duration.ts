import { unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import { atlasYears, countsAsPlay, decodeAtlas } from "../../apps/spotify/shared/atlas";

const batchSize = 80;
const pauseMs = 250;
const databaseName = "here-spotify-history-prod";

async function cf(...args: ReadonlyArray<string>) {
  const child = Bun.spawn(["cf", ...args], { stdout: "pipe", stderr: "inherit" });
  const [output, code] = await Promise.all([new Response(child.stdout).text(), child.exited]);
  if (code) {
    throw new Error(`cf ${args.slice(0, 2).join(" ")} failed; rerun from the last year printed`);
  }
  return output;
}

const Databases = Schema.fromJsonString(
  Schema.Array(Schema.Struct({ uuid: Schema.String, name: Schema.String })),
);
const database = Schema.decodeUnknownSync(Databases)(await cf("d1", "list")).find(
  ({ name }) => name === databaseName,
);
if (!database) {
  throw new Error(`${databaseName} not found`);
}

const file = join(tmpdir(), `backfill-${process.pid}.json`);
const from = process.argv[2] ?? "";
const to = process.argv[3] ?? "9999";
for (const year of atlasYears.filter((value) => value >= from && value <= to)) {
  const atlas = decodeAtlas(
    await (await fetch(`https://music.guidefari.com/api/listening/history?year=${year}`)).json(),
  );
  const short = atlas.rows.flatMap(([at, id, ms]) => {
    const uri = atlas.tracks[id]?.[0];
    return uri && !countsAsPlay(ms) ? [{ at, uri, ms }] : [];
  });
  let changed = 0;
  for (let start = 0; start < short.length; start += batchSize) {
    await Bun.write(
      file,
      JSON.stringify(
        short.slice(start, start + batchSize).map(({ at, uri, ms }) => ({
          sql: "UPDATE listening_plays SET ms_played = ? WHERE account_id = (SELECT account_id FROM history_sync WHERE source = 'spotify') AND played_at = ? AND uri = ?",
          params: [String(ms), String(at), uri],
        })),
      ),
    );
    const output = await cf("d1", "query", database.uuid, "--batch", `@${file}`);
    changed += [...output.matchAll(/"changes":\s*(\d+)/g)].reduce(
      (sum, m) => sum + Number(m[1]),
      0,
    );
    await Bun.sleep(pauseMs);
  }
  console.log(`${year}: ${short.length} short plays, ${changed} rows updated`);
}
await unlink(file).catch(() => undefined);
