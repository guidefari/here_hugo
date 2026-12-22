import { Schema } from "effect";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { ArtistCreditSource, artistCreditsKey } from "../../packages/spotify-api/artist-credits";
import { parseArtistCreditArgs, prepareArtistCredits } from "./reuse-artist-credits";

const id = "0000000000000000000001";
const source = Schema.decodeUnknownSync(ArtistCreditSource)([
  { trackId: id, artists: [{ id, name: "Private artist" }] },
]);
const raw = JSON.stringify({
  checked: 10,
  completed: 9,
  tracks: [{ trackId: id, title: "Title", artist: "Private artist", album: "", savedAt: 1 }],
});

function store(
  options: { existing?: boolean; stale?: boolean; uncertain?: boolean; readError?: boolean } = {},
) {
  const writes: Array<{ path: string; body: unknown }> = [];
  const reads: Array<string> = [];
  let likesReads = 0;
  return {
    writes,
    reads,
    admin: {
      musicBindings: async () => [{ name: "CURRENT", namespace_id: "private-namespace" }],
      cloudRequest: async (path: string, init?: RequestInit) => {
        if (init?.method === "PUT") {
          writes.push({ path, body: init.body });
          if (options.uncertain) {
            throw new Error("PRIVATE-RESPONSE");
          }
          return Response.json({ success: true });
        }
        reads.push(path);
        if (path.endsWith(encodeURIComponent(artistCreditsKey))) {
          if (options.readError) {
            throw new Error("PRIVATE-ERROR");
          }
          if (options.existing) {
            return new Response("{}");
          }
          throw new Error(
            "Cloudflare administration failed (404); verify state before retrying writes",
          );
        }
        likesReads += 1;
        return new Response(options.stale && likesReads > 1 ? `${raw}\n` : raw);
      },
    },
  };
}

it("dry runs with counts only and publishes just the absent private key without rewriting likes", async () => {
  const dry = store();
  const report = await prepareArtistCredits(source, 1, "dry-run", dry.admin, () => {});
  expect(report).toMatchObject({ published: false, refused: false, coverage: { matched: 1 } });
  expect(dry.writes).toEqual([]);
  expect(JSON.stringify(report)).not.toContain("Private artist");
  expect(JSON.stringify(report)).not.toContain(id);
  const live = store();
  await prepareArtistCredits(source, 1, "publish", live.admin, () => {});
  expect(live.writes).toHaveLength(1);
  expect(live.writes[0]?.path).toBe(
    `/storage/kv/namespaces/private-namespace/values/${encodeURIComponent(artistCreditsKey)}`,
  );
  expect(live.writes[0]?.body).toBe(
    JSON.stringify({
      version: 1,
      capturedAt: 1,
      tracks: { [id]: [{ id, name: "Private artist" }] },
    }),
  );
  expect(live.reads).toHaveLength(4);
  expect(live.reads.every((path) => path.startsWith("/storage/kv/namespaces/"))).toBe(true);
});

it("refuses conflicting historical source rows without publishing any candidate index", async () => {
  const state = store();
  const conflicting = Schema.decodeUnknownSync(ArtistCreditSource)([
    ...source,
    { trackId: id, artists: [{ id, name: "Different name" }] },
  ]);
  const result = await prepareArtistCredits(conflicting, 1, "publish", state.admin, () => {});
  expect(result).toMatchObject({
    refused: true,
    published: false,
    coverage: { conflictingSourceIds: 1 },
  });
  expect(state.writes).toEqual([]);
});

it.each([{ existing: true }, { stale: true }, { readError: true }])(
  "refuses unsafe publication without writes",
  async (options) => {
    const state = store(options);
    await expect(
      prepareArtistCredits(source, 1, "publish", state.admin, () => {}),
    ).rejects.toThrow();
    expect(state.writes).toEqual([]);
  },
);

it("never retries an uncertain PUT and identifies the inspection phase", async () => {
  const state = store({ uncertain: true });
  let phase = "";
  await expect(
    prepareArtistCredits(source, 1, "publish", state.admin, (value) => {
      phase = value;
    }),
  ).rejects.toThrow();
  expect(state.writes).toHaveLength(1);
  expect(phase).toContain("inspect private index key before retrying");
});

it("keeps help and invalid input credential-free and sanitizes private input errors", () => {
  expect(parseArtistCreditArgs([])).toBe("dry-run");
  expect(parseArtistCreditArgs(["--publish"])).toBe("publish");
  expect(parseArtistCreditArgs(["--help"])).toBe("help");
  expect(parseArtistCreditArgs(["--publish", "--publish"])).toBeNull();
  expect(parseArtistCreditArgs(["--unknown"])).toBeNull();
  for (const args of [["--help"], [], ["--bad"]]) {
    const result = spawnSync("bun", ["scripts/spotify/reuse-artist-credits.ts", ...args], {
      cwd: fileURLToPath(new URL("../..", import.meta.url)),
      input: "PRIVATE-INVALID-JSON",
      encoding: "utf8",
      timeout: 5000,
      env: { PATH: process.env.PATH },
    });
    expect(result.stdout + result.stderr).not.toContain("PRIVATE-");
    if (args[0] === "--help") {
      expect(result.status).toBe(0);
      expect(result.stdout).toContain("counts-only dry run");
    } else {
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("no private details logged");
    }
  }
});
