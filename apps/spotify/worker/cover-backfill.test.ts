import { Miniflare } from "miniflare";
import { afterAll, beforeEach, expect, it } from "vitest";
import { backfillCovers, backfillLimits } from "./cover-backfill";
import type { CoverUpstream } from "./covers";
import type { Store } from "./poll";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "backfill",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: { "index.js": { type: "esm", contents: "export default {}" } },
        },
        env: { COVERS: { type: "r2", name: "backfill-test" } },
      },
    },
  ],
});
afterAll(() => runtime.dispose());
const bucket = await runtime.getR2Bucket("COVERS");
beforeEach(async () => {
  const listed = await bucket.list();
  await Promise.all(listed.objects.map((object) => bucket.delete(object.key)));
});

const now = Date.UTC(2026, 11, 22, 12);
const minute = 60_000;
const idOf = (index: number) => String(index).padStart(22, "0");
const likes = (count: number) => ({
  checked: 1,
  completed: 1,
  tracks: Array.from({ length: count }, (_, index) => ({
    trackId: idOf(index),
    albumId: idOf(index),
    title: "Song",
    artist: "Artist",
    album: "Album",
    savedAt: 1,
  })),
});
const store = (count: number | null): Store => ({
  get: async (key) =>
    key === "spotify:likes:v1" && count !== null ? JSON.stringify(likes(count)) : null,
  put: async () => {
    throw new Error("The backfill keeps its progress with the covers");
  },
});

function upstream(online = true) {
  const calls: Array<string> = [];
  const source: CoverUpstream = {
    fetch: async (input) => {
      calls.push(input);
      if (!online) {
        return new Response(null, { status: 503 });
      }
      const id = new URL(input).searchParams.get("url")?.slice(-22);
      return id
        ? Response.json({ thumbnail_url: `https://i.scdn.co/image/ab67616d00001e02ab${id}` })
        : new Response("jpeg", { headers: { "Content-Type": "image/jpeg" } });
    },
  };
  return { calls, source };
}
const run = (at: number, source: CoverUpstream, count: number | null = 10) =>
  backfillCovers(store(count), undefined, bucket, source, at);
const images = async () => (await bucket.list({ prefix: "images/" })).objects.length;

it("stores both sizes of every cover a few at a time, then rests", async () => {
  const provider = upstream();
  expect(await run(now, provider.source)).toMatchObject({ total: 10, next: 0 });
  expect(provider.calls).toHaveLength(0);
  expect(await run(now + minute, provider.source)).toMatchObject({
    next: backfillLimits.fetched,
    stored: backfillLimits.fetched,
    finishedAt: null,
  });
  expect(provider.calls).toHaveLength(backfillLimits.fetched * 3);
  expect(await run(now + 2 * minute, provider.source)).toMatchObject({
    stored: 10,
    failed: 0,
    finishedAt: now + 2 * minute,
  });
  expect(await images()).toBe(20);
  const { length } = provider.calls;
  await run(now + 3 * minute, provider.source);
  expect(provider.calls).toHaveLength(length);
});

it("asks for nothing it already holds when it looks again a week later", async () => {
  const provider = upstream();
  for (let step = 0; step < 3; step++) {
    await run(now + step * minute, provider.source);
  }
  const later = now + 8 * 86_400_000;
  const { length } = provider.calls;
  expect(await run(later, provider.source)).toMatchObject({ builtAt: later, next: 0 });
  expect(await run(later + minute, provider.source)).toMatchObject({ stored: 0, next: 10 });
  expect(provider.calls).toHaveLength(length);
});

it("pauses for an hour when the provider refuses, then carries on", async () => {
  await run(now, upstream().source);
  const refused = upstream(false);
  expect(await run(now + minute, refused.source)).toMatchObject({
    next: backfillLimits.together,
    failed: backfillLimits.together,
    pausedUntil: now + 61 * minute,
  });
  const { length } = refused.calls;
  await run(now + 30 * minute, refused.source);
  expect(refused.calls).toHaveLength(length);
  expect(await run(now + 62 * minute, upstream().source)).toMatchObject({ next: 10, stored: 6 });
});

it("waits until saved songs have finished loading", async () => {
  expect(await run(now, upstream().source, null)).toBeNull();
  expect((await bucket.list()).objects).toHaveLength(0);
});
