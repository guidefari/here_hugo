import { Schema } from "effect";
import {
  LikedSnapshot,
  LikedTrack,
  Metadata,
  reuseLikedMetadata,
} from "../../packages/spotify-api/liked-metadata";

let phase = "arguments";
const KeyList = Schema.Struct({
  result: Schema.Array(Schema.Struct({ name: Schema.String })),
});

function coverage(value: typeof LikedSnapshot.Type) {
  return {
    tracks: value.tracks.length,
    albumId: value.tracks.filter((track) => track.albumId !== undefined).length,
    durationMs: value.tracks.filter((track) => track.durationMs !== undefined).length,
    isrc: value.tracks.filter((track) => track.isrc !== undefined).length,
    complete: value.tracks.filter(
      (track) =>
        track.albumId !== undefined && track.durationMs !== undefined && track.isrc !== undefined,
    ).length,
  };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--help") {
    console.log(
      "bun scripts/spotify/reuse-liked-metadata.ts [--publish] < private-metadata.json\nInput: JSON array of {trackId, albumId?, durationMs?, isrc?}. Default: coverage-only dry run. --publish writes only the live snapshot after an exact raw comparison; KV does not provide atomic compare-and-swap.",
    );
    return;
  }
  if (args.length > 1 || (args.length === 1 && args[0] !== "--publish")) {
    throw new Error("Invalid arguments");
  }
  const publish = args[0] === "--publish";
  phase = "historical metadata input";
  const historical = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Array(Metadata)))(
    await Bun.stdin.text(),
  );
  phase = "Cloudflare configuration";
  const { cloudRequest, musicBindings } = await import("./cloud-admin");
  const namespace = (await musicBindings()).find(
    (binding) => binding.name === "CURRENT",
  )?.namespace_id;
  if (!namespace) {
    throw new Error("Current store unavailable");
  }
  const root = `/storage/kv/namespaces/${namespace}`;
  const key = "spotify:likes:v1";
  const staging = `${key}:scan`;
  const livePath = `${root}/values/${encodeURIComponent(key)}`;
  phase = "current snapshot read";
  const [raw, keys] = await Promise.all([
    cloudRequest(livePath).then((response) => response.text()),
    cloudRequest(`${root}/keys?prefix=${encodeURIComponent(staging)}&limit=10`).then(
      async (response) => Schema.decodeUnknownSync(KeyList)(await response.json()),
    ),
  ]);
  const current = Schema.decodeUnknownSync(Schema.fromJsonString(LikedSnapshot))(raw);
  phase = "staged metadata read";
  let staged: ReadonlyArray<LikedTrack> = [];
  if (keys.result.some((entry) => entry.name === staging)) {
    const pending = Schema.decodeUnknownSync(
      Schema.fromJsonString(Schema.Struct({ total: Schema.Int, tracks: Schema.Array(LikedTrack) })),
    )(await (await cloudRequest(`${root}/values/${encodeURIComponent(staging)}`)).text());
    staged = pending.tracks;
  }
  const recovered = reuseLikedMetadata(current, [historical, staged]);
  if (publish) {
    phase = "pre-publication comparison";
    if ((await (await cloudRequest(livePath)).text()) !== raw) {
      throw new Error("Live snapshot changed");
    }
    phase = "publication, inspect live KV before retrying";
    const response = await cloudRequest(livePath, {
      method: "PUT",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(recovered),
    });
    const result = Schema.decodeUnknownSync(Schema.Struct({ success: Schema.Boolean }))(
      await response.json(),
    );
    if (!result.success) {
      throw new Error("Publication not confirmed");
    }
  }
  console.log(
    JSON.stringify({
      published: publish,
      before: coverage(current),
      after: coverage(recovered),
    }),
  );
}

try {
  await main();
} catch {
  console.error(`Liked metadata recovery stopped during ${phase}; no private details logged.`);
  process.exitCode = 1;
}
