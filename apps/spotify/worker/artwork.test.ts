import { expect, it } from "vitest";
import { Effect } from "effect";
import {
  albumGroups,
  artworkFor,
  artworkLimits,
  baseSubrequests,
  worstCaseSubrequests,
} from "./artwork";
import type { ArtworkLookup } from "./artwork";

const uri = (index: number) => `spotify:track:${String(index).padStart(22, "0")}`;
const image = (index: number) =>
  `https://image-cdn-ak.spotifycdn.com/image/${String(index).padStart(40, "a")}`;
const idOf = (input: string) => Number(new URL(input).searchParams.get("url")?.slice(-22));
const embed = (index: number) => Response.json({ thumbnail_url: image(index) });
const groups = (count: number) => Array.from({ length: count }, (_, index) => [uri(index + 1)]);
const run = (...args: Parameters<typeof artworkFor>) => Effect.runPromise(artworkFor(...args));

it("keeps the worst case well below the Free-plan subrequest cap", () => {
  expect(worstCaseSubrequests).toBe(baseSubrequests + artworkLimits.lookups);
  expect(worstCaseSubrequests).toBeLessThanOrEqual(25);
});

it("shares one lookup across every play of an album and attaches only real thumbnails", async () => {
  const requested: Array<number> = [];
  const found = await run(
    albumGroups([
      { uri: uri(1), artist: "A", album: "X" },
      { uri: uri(2), artist: "A", album: "X" },
      { uri: uri(3), artist: "B", album: "Y" },
    ]),
    {
      fetch: async (input) => {
        requested.push(idOf(input));
        return embed(idOf(input));
      },
    },
  );
  expect(requested).toEqual([1, 3]);
  expect(found).toEqual({ [uri(1)]: image(1), [uri(2)]: image(1), [uri(3)]: image(3) });
});

it("never exceeds the lookup budget or concurrency for any number of rows", async () => {
  let calls = 0;
  let active = 0;
  let peak = 0;
  const found = await run(groups(200), {
    fetch: async (input) => {
      calls += 1;
      active += 1;
      peak = Math.max(peak, active);
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 2);
      });
      active -= 1;
      return embed(idOf(input));
    },
  });
  expect(calls).toBe(artworkLimits.lookups);
  expect(peak).toBeLessThanOrEqual(artworkLimits.concurrency);
  expect(Object.keys(found)).toHaveLength(artworkLimits.lookups);
  expect(found[uri(artworkLimits.lookups + 1)]).toBeUndefined();
});

it("falls back to nothing on provider errors, bad payloads and foreign hosts", async () => {
  const responses = [
    new Response(null, { status: 404 }),
    Response.json({ thumbnail_url: "https://evil.example/image/" + "a".repeat(40) }),
    Response.json({ nothing: true }),
  ];
  const found = await run(groups(4), {
    fetch: async () => responses.shift() ?? Promise.reject(new Error("offline")),
  });
  expect(found).toEqual({});
});

it("answers from the archive first and looks up the rest only when required", async () => {
  const requested: Array<number> = [];
  const saved: Array<string> = [];
  const source: ArtworkLookup = {
    archive: {
      read: async (target) => {
        if (target === uri(2)) {
          throw new Error("archive offline");
        }
        return target === uri(1) ? image(1) : null;
      },
      save: (target) => saved.push(target),
    },
    fetch: async (input) => {
      requested.push(idOf(input));
      return embed(idOf(input));
    },
  };
  expect(await run(groups(3), source)).toEqual({ [uri(1)]: image(1) });
  expect(requested).toEqual([]);
  await run([["spotify:artist:" + "0".repeat(21) + "9"]], source);
  expect(requested.splice(0)).toEqual([9]);
  saved.length = 0;
  const found = await run(groups(3), source, true);
  expect(requested).toEqual([2, 3]);
  expect(saved).toEqual([uri(2), uri(3)]);
  expect(found).toEqual({ [uri(1)]: image(1), [uri(2)]: image(2), [uri(3)]: image(3) });
});

it("stops starting lookups once the deadline passes", async () => {
  let calls = 0;
  const started = Date.now();
  const found = await run(groups(20), {
    limits: { deadlineMs: 30 },
    fetch: (_input, init) => {
      calls += 1;
      return new Promise<Response>((_resolve, reject) => {
        init.signal.addEventListener("abort", () => reject(new Error("deadline")));
      });
    },
  });
  expect(found).toEqual({});
  expect(calls).toBeLessThanOrEqual(artworkLimits.concurrency);
  expect(Date.now() - started).toBeLessThan(1000);
});
