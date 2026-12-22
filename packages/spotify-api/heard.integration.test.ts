import { readFile } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { afterAll, expect, it } from "vitest";
import { recordHeard } from "./heard";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "heard",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: { "index.js": { type: "esm", contents: "export default {}" } },
        },
        env: { HISTORY: { type: "d1", id: "heard-test" } },
      },
    },
  ],
});
afterAll(() => runtime.dispose());
const db = await runtime.getD1Database("HISTORY");
await db
  .prepare(
    await readFile(
      new URL(
        "./history-migrations/20261220011937_listening_observations/migration.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  )
  .run();

const minute = 60_000;
const track = (letter: string) => ({
  uri: `spotify:track:${letter.repeat(22)}`,
  title: letter,
  artist: "Artist",
  album: "Album",
});

const span = (seen: number, last: number, title: string) => ({
  seen,
  last,
  title,
  reason: "uncertain",
  added: null,
});

it("keeps one span per continuous listen and separates changes, breaks and Apple evidence", async () => {
  const apple = JSON.stringify([{ id: "1" }]);
  await db
    .prepare("INSERT INTO listening_observations VALUES('apple_music',?,?,'baseline',NULL,?)")
    .bind(99 * minute, 99 * minute, apple)
    .run();
  for (const [at, letter] of [
    [1, "a"],
    [2, "a"],
    [2, "a"],
    [3, "a"],
    [4, "b"],
    [3, "a"],
    [5, "a"],
    [15, "a"],
  ] as const) {
    await recordHeard(db, track(letter), at * minute);
  }
  const { results } = await db
    .prepare(
      `SELECT observed_at/60000 AS seen, checked_at/60000 AS last, songs ->> '$[0].title' AS title,
       reason, added_count AS added FROM listening_observations WHERE source='spotify' ORDER BY 1`,
    )
    .all();
  expect(results).toEqual([span(1, 3, "a"), span(4, 4, "b"), span(5, 5, "a"), span(15, 15, "a")]);
  expect(
    await db
      .prepare("SELECT songs FROM listening_observations WHERE source='apple_music'")
      .first("songs"),
  ).toBe(apple);
});
