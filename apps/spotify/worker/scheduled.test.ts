import { Miniflare } from "miniflare";
import { afterAll, expect, it, vi } from "vitest";
import { collectLikes } from "./likes";
import { collectSavedAlbums } from "./albums";
import { scheduled } from "./scheduled";

vi.mock("./likes", () => ({ collectLikes: vi.fn(async () => {}) }));
vi.mock("./albums", () => ({ collectSavedAlbums: vi.fn(async () => {}) }));
vi.mock("./poll", () => ({ poll: vi.fn(async () => null) }));
vi.mock("./apple", () => ({ pollApple: vi.fn(async () => {}) }));
vi.mock("@here/telemetry/music", () => ({
  musicJob: () => ({ mark: () => {}, finish: async () => true }),
}));

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "scheduled",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: { "index.js": { type: "esm", contents: "export default {}" } },
        },
        env: { HISTORY: { type: "d1", id: "scheduled-test" } },
      },
    },
  ],
});
const db = await runtime.getD1Database("HISTORY");
afterAll(() => runtime.dispose());

it("polls Liked Songs and Saved Albums on staggered 30-minute slots to leave Spotify quota for play history", async () => {
  const store = { get: async () => null, put: async () => {} };
  const polledLikes: Array<number> = [];
  const polledAlbums: Array<number> = [];
  for (let minute = 3; minute < 60; minute += 5) {
    vi.mocked(collectLikes).mockClear();
    vi.mocked(collectSavedAlbums).mockClear();
    await scheduled({ scheduledTime: minute * 60_000 }, { CURRENT: store, HISTORY: db });
    if (vi.mocked(collectLikes).mock.calls.length) {
      polledLikes.push(minute);
    }
    if (vi.mocked(collectSavedAlbums).mock.calls.length) {
      polledAlbums.push(minute);
    }
  }
  expect(polledLikes).toEqual([3, 33]);
  expect(polledAlbums).toEqual([18, 48]);
});
