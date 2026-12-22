import { expect, it } from "vitest";
import { cooldownKeys } from "../../../../packages/spotify-api/cooldown";
import { blockReader, blocksKey, shareBlocks } from "./blocks";

const now = Date.UTC(2026, 11, 22, 15);
const until = now + 3_600_000;

it("names the paused job, the reason and the time it can resume, until it expires", async () => {
  const store = new Map([
    [cooldownKeys.history, String(until)],
    [`${cooldownKeys.history}:detail`, JSON.stringify({ until, kind: "quota" })],
    [cooldownKeys.catalog, String(until)],
    [`${cooldownKeys.catalog}:detail`, JSON.stringify({ until, kind: "budget" })],
  ]);
  const shared = new Map<string, string>();
  await shareBlocks(
    { get: async (key) => store.get(key) ?? null, put: async () => {} },
    { put: async (key, value) => void shared.set(key, value) },
    now,
  );
  const stored = shared.get(blocksKey) ?? null;
  const active = blockReader(stored, now);
  expect(active.describe("history")).toBe(
    "Paused: play history, because the Spotify quota for it is used up. It can resume at Tue, 22 Dec 2026 16:00:00 GMT.",
  );
  expect(active.refused("history")).toBe(true);
  expect(active.refused("catalog")).toBe(false);
  expect(active.describe("likes")).toBeNull();
  expect(blockReader(stored, until).describe("history")).toBeNull();
  expect(blockReader("broken", now).describe("history")).toBeNull();
});
