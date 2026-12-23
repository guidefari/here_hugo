import { Miniflare } from "miniflare";
import { afterAll, expect, it, vi } from "vitest";
import { collectLikes } from "./likes";
import { scheduled } from "./scheduled";

vi.mock("./likes", () => ({ collectLikes: vi.fn(async () => {}) }));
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

it("polls Liked Songs twice an hour to leave Spotify quota for play history", async () => {
  const store = { get: async () => null, put: async () => {} };
  const polled: Array<number> = [];
  for (let minute = 3; minute < 60; minute += 5) {
    vi.mocked(collectLikes).mockClear();
    await scheduled({ scheduledTime: minute * 60_000 }, { CURRENT: store, HISTORY: db });
    if (vi.mocked(collectLikes).mock.calls.length) {
      polled.push(minute);
    }
  }
  expect(polled).toEqual([3, 33]);
});
