import { Schema } from "effect";
import {
  ArtistCreditCapturedAt,
  ArtistCreditSource,
  artistCreditsKey,
  buildArtistCreditIndex,
} from "../../packages/spotify-api/artist-credits";
import { LikedSnapshot } from "../../packages/spotify-api/liked-metadata";

type CloudAdmin = {
  readonly cloudRequest: (path: string, options?: RequestInit) => Promise<Response>;
  readonly musicBindings: () => Promise<
    ReadonlyArray<{ readonly name: string; readonly namespace_id?: string }>
  >;
};

export function parseArtistCreditArgs(args: ReadonlyArray<string>) {
  if (args.length === 0) {
    return "dry-run";
  }
  if (args.length === 1 && args[0] === "--publish") {
    return "publish";
  }
  if (args.length === 1 && args[0] === "--help") {
    return "help";
  }
  return null;
}

async function requireAbsent(admin: CloudAdmin, path: string) {
  try {
    await admin.cloudRequest(path);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message ===
        "Cloudflare administration failed (404); verify state before retrying writes"
    ) {
      return;
    }
    throw error;
  }
  throw new Error("Index already exists");
}

export async function prepareArtistCredits(
  source: typeof ArtistCreditSource.Type,
  capturedAt: typeof ArtistCreditCapturedAt.Type,
  mode: "dry-run" | "publish",
  admin: CloudAdmin,
  phase: (value: string) => void,
) {
  phase("current namespace discovery");
  const namespace = (await admin.musicBindings()).find(
    (binding) => binding.name === "CURRENT",
  )?.namespace_id;
  if (!namespace) {
    throw new Error("Current store unavailable");
  }
  const root = `/storage/kv/namespaces/${namespace}/values/`;
  const livePath = `${root}${encodeURIComponent("spotify:likes:v1")}`;
  const indexPath = `${root}${encodeURIComponent(artistCreditsKey)}`;
  phase("existing private index check");
  await requireAbsent(admin, indexPath);
  phase("current snapshot read");
  const raw = await (await admin.cloudRequest(livePath)).text();
  const current = Schema.decodeUnknownSync(Schema.fromJsonString(LikedSnapshot))(raw);
  phase("credit matching");
  const built = buildArtistCreditIndex(current, source, capturedAt);
  if (!built.index) {
    return { published: false, refused: true, coverage: built.coverage };
  }
  if (mode === "publish") {
    phase("pre-publication comparison");
    if ((await (await admin.cloudRequest(livePath)).text()) !== raw) {
      throw new Error("Current snapshot changed");
    }
    await requireAbsent(admin, indexPath);
    phase("publication, inspect private index key before retrying; PUT outcome may be uncertain");
    const response = await admin.cloudRequest(indexPath, {
      method: "PUT",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(built.index),
    });
    const confirmation = Schema.decodeUnknownSync(Schema.Struct({ success: Schema.Boolean }))(
      await response.json(),
    );
    if (!confirmation.success) {
      throw new Error("Publication not confirmed");
    }
  }
  return { published: mode === "publish", refused: false, coverage: built.coverage };
}

async function main() {
  let phase = "arguments";
  try {
    const mode = parseArtistCreditArgs(process.argv.slice(2));
    if (mode === null) {
      throw new Error("Invalid arguments");
    }
    if (mode === "help") {
      console.log(
        "bun scripts/spotify/reuse-artist-credits.ts [--publish] < private-artist-credits.json\nInput: JSON array of {trackId, artists:[{id,name}]}. Default: counts-only dry run. No Spotify requests. --publish writes only new private spotify:artist-credits:v1 after exact live snapshot comparison and absence checks. KV has no atomic create/compare-and-swap; keep writers quiescent. On uncertain PUT, inspect that private key before any retry. Existing likes bytes are never written.",
      );
      return;
    }
    phase = "historical artist credit input";
    const source = Schema.decodeUnknownSync(Schema.fromJsonString(ArtistCreditSource), {
      onExcessProperty: "error",
    })(await Bun.stdin.text());
    const capturedAt = Schema.decodeUnknownSync(ArtistCreditCapturedAt)(Date.now());
    phase = "Cloudflare configuration";
    const admin = await import("./cloud-admin");
    const report = await prepareArtistCredits(source, capturedAt, mode, admin, (value) => {
      phase = value;
    });
    console.log(JSON.stringify(report));
    if (report.refused) {
      process.exitCode = 1;
    }
  } catch {
    console.error(`Artist credit recovery stopped during ${phase}; no private details logged.`);
    process.exitCode = 1;
  }
}

if (import.meta.main) {
  await main();
}
