import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";
import { afterAll, expect, it } from "vitest";
import { recordAppleWindow } from "./observations";
import { collectApple } from "../../apps/spotify/worker/apple";

const bundle = await Bun.build({
  entrypoints: [fileURLToPath(new URL("../../apps/spotify/worker/apple.ts", import.meta.url))],
  target: "browser",
});
const collector = bundle.outputs[0];
if (!collector) {
  throw new Error("Missing Apple collector bundle");
}
const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "observations",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: {
            "index.js": {
              type: "esm",
              contents: `
                import {collectApple} from "./apple.js";
                export default {
                  async fetch(request) {
                    const store = {
                      get: async key => key === "apple:grant" ? JSON.stringify({developer:"fixture",user:"fixture",expiry:9999999}) : null,
                      put: async () => {}
                    };
                    const send = async (url, init) => {
                      const outbound = new Request(url, init);
                      if (outbound.redirect !== "manual") throw new Error("Unsafe redirect mode");
                      if (request.url.endsWith("/redirect")) return Response.redirect("https://example.org");
                      return Response.json({data:[]});
                    };
                    return new Response(await collectApple(store, 1, send));
                  }
                };
              `,
            },
            "apple.js": { type: "esm", contents: await collector.text() },
          },
        },
        env: { HISTORY: { type: "d1", id: "private-test" } },
      },
    },
  ],
});
afterAll(() => runtime.dispose());
it("constructs authenticated requests in workerd and refuses redirects", async () => {
  const worker = await runtime.getWorker("observations");
  expect(await (await worker.fetch("https://fixture.test/recent")).text()).toBe("ok");
  expect(await (await worker.fetch("https://fixture.test/redirect")).text()).toBe("provider");
});
const db = await runtime.getD1Database("HISTORY");
const migration = await readFile(
  new URL(
    "./history-migrations/20261220011937_listening_observations/migration.sql",
    import.meta.url,
  ),
  "utf8",
);
await db.prepare(migration).run();

it("captures ordered changes once, keeps repeated IDs and distinguishes gaps from plays", async () => {
  const entries = new Map([
    ["apple:grant", JSON.stringify({ user: "private", developer: "private", expiry: 9_999_999 })],
  ]);
  const store = {
    get: async (key: string) => entries.get(key) ?? null,
    put: async (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  const capture = (time: number, ids: ReadonlyArray<string>) =>
    collectApple(
      store,
      time,
      async () =>
        Response.json({
          data: ids.map((id) => ({
            id,
            type: "songs",
            attributes: {
              name: id,
              artistName: "artist",
              url: `https://music.apple.com/za/song/${id}?private`,
            },
          })),
        }),
      db,
    );
  await capture(1, ["1", "2", "3"]);
  await capture(2, ["1", "2", "3"]);
  await Promise.all([capture(3, ["1", "1", "2"]), capture(3, ["1", "1", "2"])]);
  await capture(4, ["4", "5", "6"]);
  await capture(5, ["4", "5"]);
  await capture(6, ["4", "5", "6"]);
  await capture(7, ["4", "5", "6", "8"]);
  await capture(8, ["4", "5", "6"]);
  await capture(400_000, ["7", "4", "5"]);
  expect(await recordAppleWindow(db, { checkedAt: 400_001, songs: [] })).toBe("empty");
  const rows = await db
    .prepare(
      `SELECT observed_at,checked_at,reason,added_count,songs FROM listening_observations ORDER BY observed_at`,
    )
    .all();
  expect(rows.results).toMatchObject([
    { observed_at: 1, checked_at: 2, reason: "baseline", added_count: null },
    { observed_at: 3, reason: "advanced", added_count: 1 },
    { observed_at: 4, checked_at: 8, reason: "uncertain", added_count: null },
    { observed_at: 400_000, reason: "gap", added_count: null },
  ]);
  expect(JSON.stringify(rows.results)).not.toContain("private");
  expect(
    await db
      .prepare(
        "SELECT json_extract(songs,'$[1].id') AS id FROM listening_observations WHERE observed_at=3",
      )
      .first("id"),
  ).toBe("1");
});
