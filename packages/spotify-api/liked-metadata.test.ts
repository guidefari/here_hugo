import { Schema } from "effect";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { LikedSnapshot, LikedTrack, Metadata, reuseLikedMetadata } from "./liked-metadata";
import { liveLikes } from "./liked-songs";
import { visibleListening } from "./listening";
import { savedInitial } from "./saved-library";

const id = (value: number) => String(value).padStart(22, "0");
const track = (value: number) =>
  LikedTrack.make({
    trackId: id(value),
    title: `Current ${value}`,
    artist: "Current artist",
    album: "Current album",
    savedAt: 100 - value,
  });
const snapshot = (tracks: ReadonlyArray<LikedTrack>) =>
  LikedSnapshot.make({ checked: 123, completed: 45, tracks });

it("fills only missing metadata for exact IDs without changing membership, order or freshness", () => {
  const current = snapshot([track(2), track(1), track(3)]);
  const before = JSON.stringify(current);
  const historical = Schema.decodeUnknownSync(Schema.Array(Metadata))([
    {
      trackId: id(1),
      albumId: id(11),
      durationMs: 180_000,
      isrc: "PRIVATE-ISRC",
      title: "Historical title",
      artist: "Historical artist",
      album: "Historical album",
      savedAt: 0,
      account: "PRIVATE-ACCOUNT",
    },
    { trackId: id(4), durationMs: 1, isrc: "UNLIKED" },
  ]);
  expect(reuseLikedMetadata(current, [historical])).toEqual({
    checked: 123,
    completed: 45,
    tracks: [
      track(2),
      { ...track(1), albumId: id(11), durationMs: 180_000, isrc: "PRIVATE-ISRC" },
      track(3),
    ],
  });
  expect(JSON.stringify(current)).toBe(before);
  expect(historical[0]).not.toHaveProperty("account");
});

it("uses per-field newest source priority with live metadata highest, including known nulls", () => {
  const current = snapshot([
    { ...track(1), albumId: null, durationMs: 0, isrc: null },
    { ...track(2), isrc: "LIVE" },
    track(3),
  ]);
  const historical = [
    { trackId: id(1), albumId: id(11), durationMs: 180_000, isrc: "OLD" },
    { trackId: id(2), albumId: id(12), durationMs: 180_000, isrc: "OLD" },
    { trackId: id(3), albumId: id(13), durationMs: 180_000, isrc: "OLD" },
  ];
  const staged = [
    { trackId: id(1), albumId: id(21), durationMs: 200_000, isrc: "STAGED" },
    { trackId: id(2), durationMs: null, isrc: "STAGED" },
    { trackId: id(3), albumId: null, isrc: "STAGED" },
  ];
  expect(reuseLikedMetadata(current, [historical, staged])).toEqual(
    snapshot([
      { ...track(1), albumId: null, durationMs: 0, isrc: null },
      { ...track(2), albumId: id(12), durationMs: null, isrc: "LIVE" },
      { ...track(3), albumId: null, durationMs: 180_000, isrc: "STAGED" },
    ]),
  );
});

it("leaves unknown metadata absent and repeated recovery is idempotent", () => {
  const current = snapshot([track(1)]);
  expect(reuseLikedMetadata(current, [])).toEqual(current);
  expect(reuseLikedMetadata(current, [[{ trackId: id(2), durationMs: 10 }]])).toEqual(current);
  const sources = [[{ trackId: id(1), durationMs: 180_000 }]];
  const recovered = reuseLikedMetadata(current, sources);
  expect(recovered.tracks[0]).not.toHaveProperty("albumId");
  expect(recovered.tracks[0]).not.toHaveProperty("isrc");
  expect(reuseLikedMetadata(recovered, sources)).toEqual(recovered);
});

it("rejects invalid metadata IDs, fractional durations and malformed snapshots", () => {
  const decode = Schema.decodeUnknownSync(Metadata);
  expect(() => decode({ trackId: "bad" })).toThrow();
  expect(() => decode({ trackId: id(1), albumId: "bad" })).toThrow();
  expect(() => decode({ trackId: id(1), durationMs: 1.5 })).toThrow();
  expect(() => decode({ trackId: id(1), isrc: 123 })).toThrow();
  expect(() =>
    Schema.decodeUnknownSync(LikedSnapshot)({ checked: 1, completed: 1, tracks: [{}] }),
  ).toThrow();
  expect(decode({ trackId: id(1), albumId: null, durationMs: null, isrc: null })).toEqual({
    trackId: id(1),
    albumId: null,
    durationMs: null,
    isrc: null,
  });
});

it("keeps recovered private metadata out of the public liked-song response", async () => {
  const recovered = reuseLikedMetadata(snapshot([track(1)]), [
    [{ trackId: id(1), albumId: id(99), durationMs: 180_000, isrc: "PRIVATE-ISRC" }],
  ]);
  const page = await liveLikes(
    { get: async () => JSON.stringify(recovered), put: async () => {} },
    savedInitial,
    null,
    visibleListening,
  );
  expect(page?.items).toEqual([
    {
      title: "Current 1",
      artist: "Current artist",
      album: "Current album",
      savedAt: 99,
      url: `https://open.spotify.com/track/${id(1)}`,
      albumRef: { service: "spotify", id: id(99) },
    },
  ]);
  expect(JSON.stringify(page)).not.toMatch(/albumId|durationMs|isrc|PRIVATE-ISRC/);
});

it.each([
  '[{"trackId":"PRIVATE-INVALID-ID","isrc":"PRIVATE-ISRC"}]',
  JSON.stringify([{ trackId: id(1), durationMs: "PRIVATE-INVALID-DURATION" }]),
  "PRIVATE-INVALID-JSON",
])("rejects invalid historical stdin without logging private input", (input) => {
  const result = spawnSync("bun", ["scripts/spotify/reuse-liked-metadata.ts"], {
    cwd: fileURLToPath(new URL("../..", import.meta.url)),
    input,
    encoding: "utf8",
    timeout: 5000,
  });
  expect(result.status).toBe(1);
  expect(result.stdout).toBe("");
  expect(result.stderr).toBe(
    "Liked metadata recovery stopped during historical metadata input; no private details logged.\n",
  );
  expect(result.stderr).not.toContain("PRIVATE-");
});
