import { expect, it } from "vitest";
import { collectRecent, historyCursor } from "./recent-history";
it("follows cursors, deduplicates overlap and retains repeated tracks at different times", async () => {
  const first = { uri: "spotify:track:a", playedAt: "2026-12-16T12:05:00Z" };
  const second = { ...first, playedAt: "2026-12-16T12:04:00Z" };
  let pages = 0;
  const result = await collectRecent(async (cursor) => {
    pages++;
    if (pages === 1) {
      expect(cursor).toEqual({ after: 1 });
      return {
        items: [first],
        next: "https://api.spotify.com/v1/me/player/recently-played?before=1797422700000",
      };
    }
    expect(cursor).toEqual({ before: 1_797_422_700_000 });
    return { items: [first, second], next: null };
  }, 1);
  expect(result).toEqual([first, second]);
});
it("does not report partial results after a failed page or cursor loop", async () => {
  let calls = 0;
  await expect(
    collectRecent(async () => {
      if (++calls === 2) {
        throw new Error("Unavailable");
      }
      return { items: [], next: "https://api.spotify.com/v1/me/player/recently-played?before=123" };
    }),
  ).rejects.toThrow("Unavailable");
  await expect(
    collectRecent(async () => ({
      items: [],
      next: "https://api.spotify.com/v1/me/player/recently-played?before=123",
    })),
  ).rejects.toThrow("Repeated");
  expect(() => historyCursor("https://evil.example/?after=1")).toThrow("Unexpected");
});
it("stops at the saved overlap boundary instead of crawling older history", async () => {
  let calls = 0;
  const result = await collectRecent(async () => {
    calls++;
    return {
      items: [
        { uri: "new", playedAt: "2026-12-16T12:05:00Z" },
        { uri: "old", playedAt: "2026-12-16T11:00:00Z" },
      ],
      next: "https://api.spotify.com/v1/me/player/recently-played?before=1",
    };
  }, Date.parse("2026-12-16T12:00:00Z"));
  expect(calls).toBe(1);
  expect(result.map((p) => p.uri)).toEqual(["new"]);
});
