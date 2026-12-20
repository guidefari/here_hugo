import { gzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { deriveEvidence, recordingIndex, scrobbleCounts } from "./evidence";
import { decodeAtlas } from "../shared/atlas";

const trackId = "t".repeat(22);
const uri = `spotify:track:${trackId}`;
const recording = { title: "Song", artist: "Artist", durationMs: 180_000, isrc: "USQE92100257" };
const song = { ...recording, trackId, album: "Album", savedAt: 10 };
const apple = {
  ...recording,
  album: "Album",
  url: "https://music.apple.com/za/song/1",
  image: null,
  savedAt: null,
};
const data = decodeAtlas({
  tracks: [
    [uri, "Song", "Artist", "Album"],
    ["other", "Other", "Hidden", "Album"],
  ],
  rows: [
    [1, 0, 90_000, 0],
    [2, 0, 89_999, 0],
    [3, 0, null, 0],
    [4, 1, 200_000, 0],
  ],
});

it("retains distinct catalog editions without assigning durations from Apple", () => {
  const index = recordingIndex(
    [song],
    [
      apple,
      apple,
      { ...apple, url: "https://music.apple.com/za/song/2" },
      { ...apple, isrc: null, url: "https://music.apple.com/za/song/3" },
    ],
  );
  expect(index.links[uri]).toEqual([apple.url, "https://music.apple.com/za/song/2"]);
  expect(scrobbleCounts(data, index.durations)).toEqual({
    qualified: 1,
    belowThreshold: 1,
    unknown: 2,
  });
  expect(
    scrobbleCounts(data, recordingIndex([{ ...song, durationMs: null }], [apple]).durations)
      .unknown,
  ).toBe(4);
});

it("waits for complete inputs and checkpoints only successful years after exclusions", async () => {
  const entries = new Map<string, string>();
  const store = {
    get: async (key: string) => entries.get(key) ?? null,
    put: async (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  const now = 100;
  expect(await deriveEvidence(store, now)).toBe("waiting");
  entries.set("spotify:likes:v1", JSON.stringify({ checked: 10, completed: 10, tracks: [song] }));
  entries.set("apple:library:v1:track", JSON.stringify({ checked: 20, items: [apple] }));
  entries.set("listening:hidden", JSON.stringify({ artists: ["Hidden"], albums: [], tracks: [] }));
  expect(await deriveEvidence(store, now)).toBe("indexed");
  const key = "listening:evidence:v1:state";
  const state = entries.get(key);
  await expect(deriveEvidence(store, now + 1)).rejects.toThrow();
  expect(entries.get(key)).toBe(state);
  entries.set("atlas:v1:2026", gzipSync(JSON.stringify(data)).toString("base64"));
  expect(await deriveEvidence(store, now + 2)).toBe("counted");
  expect(entries.get("listening:evidence:v1:2026")).toBe(
    JSON.stringify({ created: now, qualified: 1, belowThreshold: 1, unknown: 1 }),
  );
  expect(entries.get(key)).not.toContain("2026");
});
