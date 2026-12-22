import { expect, it } from "vitest";
import { createHotStore, memoizeByRaw } from "./hot-cache";

it("memoizes parsed payloads by exact string identity and re-parses on change", () => {
  let calls = 0;
  const parse = memoizeByRaw((raw: string) => {
    calls += 1;
    return { size: raw.length, raw };
  });
  const first = '{"count":1}';
  const second = '{"count":22}';
  expect(parse(first)).toEqual({ size: 11, raw: first });
  expect(parse(first)).toEqual({ size: 11, raw: first });
  expect(calls).toBe(1);
  expect(parse(second)).toEqual({ size: 12, raw: second });
  expect(calls).toBe(2);
});

it("caches slow-changing keys, deduplicates in-flight reads, skips volatile keys and invalidates on put", async () => {
  let clock = 1000;
  const reads: Array<string> = [];
  const data = new Map<string, string>([
    ["spotify:likes:v1", "likes-v1"],
    ["playback", "now-1"],
  ]);
  let releaseLikes: (() => void) | undefined;
  const store = createHotStore(
    {
      async get(key) {
        reads.push(key);
        if (key === "spotify:likes:v1" && reads.filter((k) => k === key).length === 1) {
          await new Promise<void>((resolve) => {
            releaseLikes = resolve;
          });
        }
        return data.get(key) ?? null;
      },
      async put(key, value) {
        data.set(key, value);
      },
    },
    { entries: new Map(), inflight: new Map(), now: () => clock },
  );

  const pendingA = store.get("spotify:likes:v1");
  const pendingB = store.get("spotify:likes:v1");
  releaseLikes?.();
  expect(await Promise.all([pendingA, pendingB])).toEqual(["likes-v1", "likes-v1"]);
  expect(reads).toEqual(["spotify:likes:v1"]);

  expect(await store.get("spotify:likes:v1")).toBe("likes-v1");
  expect(reads).toEqual(["spotify:likes:v1"]);

  expect(await store.get("playback")).toBe("now-1");
  data.set("playback", "now-2");
  expect(await store.get("playback")).toBe("now-2");

  await store.put("spotify:likes:v1", "likes-v2");
  expect(await store.get("spotify:likes:v1")).toBe("likes-v2");
  expect(reads.filter((k) => k === "spotify:likes:v1")).toHaveLength(2);

  clock += 61_000;
  data.set("spotify:likes:v1", "likes-v3");
  expect(await store.get("spotify:likes:v1")).toBe("likes-v3");
  expect(reads.filter((k) => k === "spotify:likes:v1")).toHaveLength(3);
});
