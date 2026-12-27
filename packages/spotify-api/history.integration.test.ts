import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { Effect, Layer, Option, Schema } from "effect";
import { Miniflare } from "miniflare";
import { readFile } from "node:fs/promises";
import {
  HistoryBatch,
  HistoryFailure,
  HistorySource,
  HistoryStore,
  collectHistory,
} from "./history";
import { historyStore } from "./history-d1";
import { historyHealth } from "./history-health";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "history",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: {
            "index.js": {
              type: "esm",
              contents: "export default { fetch() { return new Response('private'); } }",
            },
          },
        },
        env: { HISTORY: { type: "d1", id: "history-test" } },
      },
    },
  ],
});
const database = await runtime.getD1Database("HISTORY");
const store = historyStore(database);
const start = Date.parse("2026-12-18T12:00:00Z");
const play = {
  playedAt: "2026-12-18T11:59:00Z",
  uri: "spotify:track:1234567890123456789012",
  title: "Private title",
  artist: "Private artist",
  album: "Private album",
};
const batch = Schema.decodeUnknownSync(HistoryBatch)({ accountId: "owner", plays: [play, play] });
const source = (read: typeof HistorySource.Service.read) =>
  Layer.succeed(HistorySource, HistorySource.of({ read }));
const run = (read: typeof HistorySource.Service.read, id = "run-one", now = start) =>
  collectHistory({ id, now: () => now }).pipe(
    Effect.provide(Layer.merge(store, source(read))),
    Effect.runPromise,
  );
const Count = Schema.Struct({ total: Schema.Int });
async function count() {
  return Schema.decodeUnknownSync(Count)(
    await database.prepare("SELECT count(*) AS total FROM listening_plays").first(),
  ).total;
}
beforeAll(async () => {
  const sql = await readFile(
    new URL("./history-migrations/20261218053551_calm_dark_beast/migration.sql", import.meta.url),
    "utf8",
  );
  for (const statement of sql
    .split("--> statement-breakpoint")
    .map((s) => s.trim())
    .filter(Boolean)) {
    await database.prepare(statement).run();
  }
  await database
    .prepare(
      await readFile(
        new URL("./history-migrations/20261227132905_play_duration/migration.sql", import.meta.url),
        "utf8",
      ),
    )
    .run();
});
beforeEach(async () => {
  await database.batch([
    database.prepare("DELETE FROM listening_plays"),
    database.prepare("DELETE FROM history_sync"),
  ]);
});
afterAll(() => runtime.dispose());

it("checks successful collection even when idle and fails closed after fifteen minutes", async () => {
  const request = new Request("https://music.guidefari.com/api/health");
  expect((await historyHealth(request, undefined, start)).status).toBe(503);
  expect((await historyHealth(request, database, start)).status).toBe(503);
  await run(() => Effect.succeed({ ...batch, plays: [] }));
  const ok = await historyHealth(request, database, start + 899_999);
  expect(ok.status).toBe(204);
  expect(ok.headers.get("Cache-Control")).toBe("no-store");
  expect(await ok.text()).toBe("");
  expect((await historyHealth(request, database, start + 900_000)).status).toBe(503);
});

it("commits plays and checkpoints together, deduplicates retries, and preserves repeated listens", async () => {
  expect(await run(() => Effect.succeed(batch))).toEqual({ status: "collected", received: 2 });
  expect(await count()).toBe(1);
  await run(
    (after) => {
      expect(after).toBe(Date.parse(play.playedAt) - 86_400_000);
      return Effect.succeed({
        ...batch,
        plays: [play, { ...play, playedAt: "2026-12-18T12:00:00Z" }],
      });
    },
    "run-two",
    start + 300_000,
  );
  expect(await count()).toBe(2);
  expect(
    await database.prepare("SELECT checkpoint_at, last_success_at FROM history_sync").first(),
  ).toMatchObject({ checkpoint_at: start, last_success_at: start + 300_000 });
});
it("does not advance progress on provider failure and records only a sanitized reason", async () => {
  await run(() => Effect.succeed(batch));
  await expect(
    run(() => Effect.fail(new HistoryFailure({ kind: "provider" })), "failed", start + 300_000),
  ).rejects.toThrow();
  expect(await count()).toBe(1);
  const state = await database.prepare("SELECT * FROM history_sync").first();
  expect(state).toMatchObject({
    checkpoint_at: Date.parse(play.playedAt),
    failure_kind: "provider",
    lease_id: null,
  });
  expect(JSON.stringify(state)).not.toContain("Private");
});
it("excludes overlapping runs and recovers an interrupted lease without stale writes", async () => {
  const acquire = (id: string, now: number) =>
    Effect.flatMap(HistoryStore, (s) => s.acquire(id, now)).pipe(
      Effect.provide(store),
      Effect.runPromise,
    );
  const first = await acquire("interrupted", start);
  expect(Option.isSome(first)).toBe(true);
  expect(await run(() => Effect.die("must not call Spotify"), "overlap")).toEqual({
    status: "busy",
  });
  const second = await acquire("resumed", start + 120_001);
  if (Option.isNone(first) || Option.isNone(second)) {
    throw new Error("Lease fixture failed");
  }
  const stale = await HistoryStore.use((s) => s.commit(first.value, batch, start + 120_001)).pipe(
    Effect.provide(store),
    Effect.runPromise,
  );
  expect(stale).toBe(false);
  expect(await count()).toBe(0);
  expect(
    await HistoryStore.use((s) => s.commit(second.value, batch, start + 120_002)).pipe(
      Effect.provide(store),
      Effect.runPromise,
    ),
  ).toBe(true);
  expect(await count()).toBe(1);
});
it("rolls back inserted plays when checkpoint persistence fails", async () => {
  await database
    .prepare(`CREATE TRIGGER reject_commit BEFORE UPDATE OF last_success_at ON history_sync
    BEGIN SELECT RAISE(ABORT, 'test checkpoint failure'); END`)
    .run();
  try {
    await expect(run(() => Effect.succeed(batch))).rejects.toThrow();
    expect(await count()).toBe(0);
    expect(
      await database.prepare("SELECT checkpoint_at, failure_kind FROM history_sync").first(),
    ).toMatchObject({ checkpoint_at: null, failure_kind: "storage" });
  } finally {
    await database.prepare("DROP TRIGGER reject_commit").run();
  }
});
it("refuses changed accounts and leaves existing history intact", async () => {
  await run(() => Effect.succeed(batch));
  await expect(
    run(() => Effect.succeed({ ...batch, accountId: "someone-else" }), "other", start + 300_000),
  ).rejects.toThrow();
  expect(await count()).toBe(1);
  expect(
    await database.prepare("SELECT account_id, failure_kind FROM history_sync").first(),
  ).toMatchObject({ account_id: "owner", failure_kind: "account-mismatch" });
});
it("keeps finite-window uncertainty visible after a long collection interruption", async () => {
  await run(() => Effect.succeed(batch));
  const later = start + 3_600_000;
  await run(
    () =>
      Effect.succeed({
        accountId: "owner",
        plays: Array.from({ length: 50 }, (_, i) => ({
          ...play,
          playedAt: new Date(later - i * 1000).toISOString(),
        })),
      }),
    "catch-up",
    later,
  );
  expect(
    await database.prepare("SELECT coverage_warning_at FROM history_sync").first(),
  ).toMatchObject({ coverage_warning_at: later });
});
it("persists a full bounded catch-up without exceeding D1's parameter limit", async () => {
  const plays = Array.from({ length: 1000 }, (_, i) => ({
    ...play,
    playedAt: new Date(start - i * 1000).toISOString(),
  }));
  await run(() => Effect.succeed({ accountId: "owner", plays }));
  expect(await count()).toBe(1000);
  const plan = await database
    .prepare(
      "EXPLAIN QUERY PLAN SELECT uri FROM listening_plays WHERE account_id = ? AND played_at > ? ORDER BY played_at, uri LIMIT 50",
    )
    .bind("owner", start - 1000)
    .all();
  expect(JSON.stringify(plan.results)).toContain("COVERING INDEX");
});
