import { gzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { atlasResponse } from "./atlas";
import { decodeAtlas } from "../shared/atlas";
import { summarize, unpack } from "../src/history/events";

const jan = new Date(2024, 0, 3).getTime();
const feb = new Date(2024, 1, 1).getTime();
const data = decodeAtlas({
  tracks: [
    ["hidden", "Hidden", "A", "Record"],
    ["track", "First", "B", "Record"],
    ["another", "Second", "C", "Live"],
    ["third", "Third", "D", "Other"],
  ],
  rows: [
    [jan, 0, 100, 1],
    [jan, 1, 60_000, 3],
    [feb, 1, null, 0],
    [feb, 2, 100, 4],
    [feb, 3, 100, 1],
  ],
});
const request = new Request("https://music.guidefari.com/api/listening/history?year=2024");
it("removes hidden metadata and remaps play indexes before sending an annual snapshot", async () => {
  const compressed = gzipSync(JSON.stringify(data)).toString("base64");
  const hidden = JSON.stringify({
    tracks: ["hidden"],
    artists: ["C"],
    albums: [{ artist: "D", album: "Other" }],
  });
  const response = await atlasResponse(request, {
    get: async (key) => (key === "listening:hidden" ? hidden : compressed),
    put: async () => {},
  });
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.json()).toEqual({
    tracks: [data.tracks[1]],
    rows: [
      [jan, 0, 60_000, 3],
      [feb, 0, null, 0],
    ],
  });
});
it("fails closed on unreadable visibility and refuses arbitrary KV keys", async () => {
  const store = { get: async () => "bad", put: async () => {} };
  expect((await atlasResponse(request, store)).status).toBe(503);
  expect(
    (await atlasResponse(new Request("https://example.org/?year=apple:grant"), store)).status,
  ).toBe(400);
});
it("filters local months without losing year context or assigning time to unknown events", () => {
  const events = unpack(data);
  const hours = summarize(events, "FIRST", 0, 202_402, true, "Artists");
  expect(hours.months.get(202_401)).toBe(60_000);
  expect(hours.selected).toHaveLength(1);
  expect(hours.measured).toBe(0);
  expect(hours.ranks).toEqual([]);
  expect(summarize(events, "First", 0, 2024, false, "Albums").ranks).toEqual([["Record · B", 2]]);
  expect(summarize(events, "Record", 2, 0, true, "Tracks").skips).toBe(1);
  expect(summarize(events, "", 4, 0, false, "Artists").ranks).toEqual([["C", 1]]);
});
