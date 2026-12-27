import { atlasYears, decodeAtlas } from "../../apps/spotify/shared/atlas";
import { musicBindings } from "./cloud-admin";

const batchSize = 30;
const pauseMs = 250;
const database = (await musicBindings()).find((binding) => binding.name === "HISTORY")?.id;
const root = `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}`;

async function batch(statements: ReadonlyArray<{ sql: string; params: ReadonlyArray<unknown> }>) {
  const response = await fetch(`${root}/d1/database/${database}/query`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ batch: statements }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(
      `Backfill stopped (${response.status}); rerun to resume: ${await response.text()}`,
    );
  }
}

const from = process.argv[2] ?? atlasYears[0];
for (const year of atlasYears.filter((value) => value >= (from ?? ""))) {
  const atlas = decodeAtlas(
    await (await fetch(`https://music.guidefari.com/api/listening/history?year=${year}`)).json(),
  );
  const short = atlas.rows.flatMap(([at, id, ms]) => {
    const uri = atlas.tracks[id]?.[0];
    return uri && ms !== null && ms < 30_000 ? [{ at, uri, ms }] : [];
  });
  for (let start = 0; start < short.length; start += batchSize) {
    await batch(
      short.slice(start, start + batchSize).map(({ at, uri, ms }) => ({
        sql: "UPDATE listening_plays SET ms_played = ? WHERE account_id = (SELECT account_id FROM history_sync WHERE source = 'spotify') AND played_at = ? AND uri = ?",
        params: [ms, at, uri],
      })),
    );
    await Bun.sleep(pauseMs);
  }
  console.log(`${year}: ${short.length} short plays marked`);
}
