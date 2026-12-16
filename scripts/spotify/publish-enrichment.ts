import { Option, Schema } from "effect";
import { mkdir, writeFile } from "node:fs/promises";
import { Catalogue } from "../../apps/spotify/src/playlists";
import { Enrichment } from "../../packages/spotify-api/playlist-enrichment";
import { publicEnrichment } from "../../packages/spotify-api/public-enrichment";

const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!account || !token) {
  throw new Error("Cloudflare publishing credentials unavailable");
}
const base = `https://api.cloudflare.com/client/v4/accounts/${account}`;
async function read(path: string) {
  const response = await fetch(`${base}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Cloudflare metadata read failed (${response.status})`);
  }
  return response;
}
const settings = Schema.decodeUnknownSync(
  Schema.Struct({
    result: Schema.Struct({
      bindings: Schema.Array(
        Schema.Struct({
          name: Schema.String,
          namespace_id: Schema.optionalKey(Schema.String),
        }),
      ),
    }),
  }),
)(await (await read("/workers/scripts/here-spotify-prod/settings")).json());
const namespace = settings.result.bindings.find(
  (binding) => binding.name === "CURRENT",
)?.namespace_id;
if (!namespace) {
  throw new Error("Playlist store unavailable");
}
const prefix = `/storage/kv/namespaces/${namespace}/values`;
const current = Schema.decodeUnknownSync(Catalogue)(
  await (await read(`${prefix}/catalogue:public`)).json(),
);
const enrichment = Schema.decodeUnknownSync(Enrichment)(
  await Bun.file("apps/spotify/src/playlist-enrichment.json").json(),
);
const prepared = publicEnrichment(current, enrichment);
if (Option.isNone(prepared)) {
  throw new Error("Catalogue capture differs or enrichment is incomplete; publication stopped");
}
await mkdir(".cache", { recursive: true });
await writeFile(".cache/music-public-before.json", JSON.stringify(current), { mode: 0o600 });
await writeFile(".cache/music-overlay-prepared.json", JSON.stringify(prepared.value), {
  mode: 0o600,
});
const entries = Object.values(prepared.value.playlists);
const summary = {
  playlists: entries.length,
  withSounds: entries.filter((entry) => entry.sounds.length > 0).length,
  revision: current.revision ?? 0,
  enrichmentVersion: prepared.value.generatedAt,
};
if (!process.argv.includes("--publish")) {
  console.log(JSON.stringify({ ...summary, published: false }));
} else {
  const previous = await fetch(`${base}${prefix}/catalogue:enrichment`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!previous.ok && previous.status !== 404) {
    throw new Error("Could not back up prior enrichment; publication stopped");
  }
  const previousText = previous.ok ? await previous.text() : null;
  await writeFile(
    `.cache/music-enrichment-backup-${crypto.randomUUID()}.json`,
    JSON.stringify({ previous: previousText, catalogue: current }),
    { mode: 0o600, flag: "wx" },
  );
  const latest = Schema.decodeUnknownSync(Catalogue)(
    await (await read(`${prefix}/catalogue:public`)).json(),
  );
  if (JSON.stringify(latest) !== JSON.stringify(current)) {
    throw new Error("Published visibility changed during preparation; publication stopped");
  }
  const response = await fetch(`${base}${prefix}/catalogue:enrichment`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "text/plain" },
    body: JSON.stringify(prepared.value),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error("Enrichment write failed; inspect KV before retrying");
  }
  const result = Schema.decodeUnknownSync(Schema.Struct({ success: Schema.Boolean }))(
    await response.json(),
  );
  if (!result.success) {
    throw new Error("Enrichment publication was not confirmed; inspect KV before retrying");
  }
  console.log(JSON.stringify({ ...summary, published: true }));
}
