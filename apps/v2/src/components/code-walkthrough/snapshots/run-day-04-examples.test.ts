import { Effect, Layer, Stream } from "effect";
import { Products, results } from "./day-04/03-search/src/search";
import { ReplyStore, saveReply } from "./day-04/04-batching/src/batch";
import { memory } from "./day-04/04-batching/src/simulation";
import { describe, expect, it } from "vitest";
import { exampleFrames, exampleHoverSymbols } from "../day-04-examples";
import { computeHovers } from "../hover-types";
import { findSnapshot } from "./index";
import { snapshotRunner } from "./run-snapshot";
import { demo as searchDemo } from "./day-04/03-search/src/demo";
import { demo as exportDemo } from "./day-04/07-export/src/demo";
import { decodeUtf8, InvalidUtf8 } from "./day-04/07-export/src/utf8";
import { demo as subscriptionDemo } from "./day-04/09-subscription/src/demo";

const output = snapshotRunner();
const messages = (lines: ReadonlyArray<string>) =>
  lines.map((line) => line.replace(/^\[\d+\.\d{2}s\] /, ""));
const position = (lines: ReadonlyArray<string>, text: string) =>
  lines.indexOf(text);

describe("Day 4 closing examples under Node", () => {
  it.concurrent.each(exampleFrames)(
    "$snapshot prints real timestamped results",
    async (frame) => {
      const lines = await output(frame.snapshot ?? "");
      expect(lines.length).toBeGreaterThan(2);
      expect(lines.every((line) => /^\[\d+\.\d{2}s\] /.test(line))).toBe(true);
    },
    15_000,
  );

  it("discards an old result due during the next query's delay", async () => {
    const queries = Stream.concat(
      Stream.make("a"),
      Stream.fromEffect(Effect.sleep(400).pipe(Effect.as("b"))),
    );
    const catalog = Layer.succeed(Products, {
      search: (query) => Effect.sleep(200).pipe(Effect.as(query)),
    });
    const shown = await Effect.runPromise(
      results(queries).pipe(Stream.runCollect, Effect.provide(catalog)),
    );
    expect(shown).toEqual(["b"]);
  });

  it.concurrent("debounces, deduplicates and interrupts the old request", async () => {
    const lines = messages(await output("day-04/03-search"));
    expect(lines.filter((line) => line.startsWith("request "))).toEqual([
      "request effect",
      "request effect streams",
    ]);
    expect(lines).toContain("interrupted effect");
    expect(position(lines, "interrupted effect")).toBeLessThan(
      position(lines, "request effect streams"),
    );
    expect(lines.filter((line) => line.startsWith("show "))).toEqual([
      "show effect streams: 3 products",
    ]);
    expect(lines).not.toContain("response effect");
  }, 15_000);

  it("keeps the last saved version if the model fails with a pending batch", async () => {
    const program = Effect.gen(function* () {
      const store = yield* ReplyStore;
      yield* store.savePartial("Saved");
      const input = Stream.concat(
        Stream.make("Pending"),
        Stream.fail("offline"),
      );
      expect(yield* Effect.flip(saveReply(input))).toBe("offline");
      return yield* store.latest;
    });
    expect(
      await Effect.runPromise(program.pipe(Effect.provide(memory(() => {})))),
    ).toBe("Saved");
  });

  it.concurrent("saves cumulative answers on size, timeout and completion", async () => {
    const lines = messages(await output("day-04/04-batching"));
    expect(lines.at(-1)).toBe(
      "Reconnected: On weekdays, the café closes at 6 pm.",
    );
    expect(lines.filter((line) => line.startsWith("saved:"))).toEqual([
      "saved: On weekdays,",
      "saved: On weekdays, the café closes",
      "saved: On weekdays, the café closes at 6 pm.",
    ]);
    expect(position(lines, "saved: On weekdays,")).toBeLessThan(
      position(lines, "delta: the café"),
    );
    expect(position(lines, "saved: On weekdays, the café closes")).toBeLessThan(
      position(lines, "delta: at 6 pm."),
    );
    expect(
      position(lines, "saved: On weekdays, the café closes at 6 pm."),
    ).toBeGreaterThan(position(lines, "source closed"));
  }, 15_000);

  it.concurrent("never fetches page three", async () => {
    const lines = messages(await output("day-04/05-pagination"));
    expect(lines.filter((line) => line.startsWith("fetch "))).toEqual([
      "fetch page 1",
      "fetch page 2",
    ]);
    expect(lines.filter((line) => line.startsWith("product "))).toEqual([
      "product 1",
      "product 2",
      "product 3",
      "product 4",
      "product 5",
    ]);
  }, 15_000);

  it.concurrent("keeps the job running after its progress viewer disconnects", async () => {
    const lines = messages(await output("day-04/06-progress"));
    expect(lines.filter((line) => line.startsWith("progress "))).toEqual([
      "progress 0/5",
      "progress 1/5",
      "progress 2/5",
    ]);
    expect(position(lines, "viewer disconnected")).toBeLessThan(
      position(lines, "job saved row 3"),
    );
    expect(lines.at(-1)).toBe("job finished: 5 rows saved");
  }, 15_000);

  it.each([255, 195])(
    "rejects malformed or unfinished UTF-8 ending in %i",
    async (byte) => {
      const input = Stream.make(Uint8Array.of(byte));
      const error = await Effect.runPromise(
        Effect.flip(Stream.runDrain(decodeUtf8(input))),
      );
      expect(error).toBeInstanceOf(InvalidUtf8);
    },
  );

  it.concurrent("decodes split UTF-8 and bounds concurrent row processing", async () => {
    const lines = messages(await output("day-04/07-export"));
    expect(lines.at(-1)).toBe("Stored 8 products");
    let active = 0;
    let maximum = 0;
    for (const line of lines) {
      if (line.startsWith("saving ")) {
        maximum = Math.max(maximum, ++active);
      }
      if (line.startsWith("imported ")) {
        active -= 1;
      }
    }
    expect(maximum).toBe(2);
    expect(active).toBe(0);
    expect(lines.filter((line) => line.startsWith("imported "))).toEqual(
      Array.from({ length: 8 }, (_, index) => `imported ${index + 1}`),
    );
    expect(lines).toContain("saving 1: Café 1");
    expect(position(lines, "imported 1")).toBeLessThan(
      position(lines, "response released"),
    );
  }, 15_000);

  it.concurrent("shows only status changes and stops after the terminal response", async () => {
    const lines = messages(await output("day-04/08-polling"));
    expect(lines.filter((line) => line.startsWith("polled "))).toHaveLength(5);
    expect(lines.filter((line) => line.startsWith("show "))).toEqual([
      "show queued",
      "show running",
      "show complete",
    ]);
    expect(lines.at(-1)).toBe("show complete");
  }, 15_000);

  it.concurrent("drops stale prices and releases the subscription", async () => {
    const lines = messages(await output("day-04/09-subscription"));
    const prices = lines.flatMap((line) => {
      const match = /^show price (\d+)$/.exec(line);
      return match?.[1] ? [Number(match[1])] : [];
    });
    expect(prices).toHaveLength(4);
    expect(prices[1]).toBeGreaterThan(102);
    expect(lines.at(-1)).toBe("subscription released");
    expect(
      lines.filter((line) => line === "subscription released"),
    ).toHaveLength(1);
  }, 15_000);

  it("displays verbatim snapshot source with compiler-backed API hovers", async () => {
    const requests = exampleFrames.map((frame) => {
      const snapshot = findSnapshot(frame.snapshot ?? "");
      if (!snapshot) {
        throw new Error(`Missing ${frame.snapshot}`);
      }
      const code = frame.lines.map(({ text }) => text).join("\n");
      expect(code).toBe(snapshot.files[frame.filename]?.trimEnd());
      return {
        code,
        symbols: exampleHoverSymbols,
        source: { filename: frame.filename, files: snapshot.files },
      };
    });
    const hovers = await Effect.runPromise(computeHovers(requests));
    expect(hovers).toHaveLength(exampleFrames.length);
    for (const frameHovers of hovers) {
      expect(frameHovers.length).toBeGreaterThan(0);
      expect(frameHovers.every(({ type }) => !/\bany\b/.test(type))).toBe(true);
    }
  }, 20_000);
});

describe("browser-safe demos honour AbortSignal", () => {
  it.concurrent.each([
    {
      name: "search",
      demo: searchDemo,
      stop: "request effect",
      release: "interrupted effect",
    },
    {
      name: "export",
      demo: exportDemo,
      stop: "saving 1: Café 1",
      release: "response released",
    },
    {
      name: "subscription",
      demo: subscriptionDemo,
      stop: "published price 101",
      release: "subscription released",
    },
  ])("$name releases active work", async ({ demo, stop, release }) => {
    const controller = new AbortController();
    const lines: Array<string> = [];
    const run = demo((line) => {
      lines.push(line);
      if (line === stop) {
        controller.abort();
      }
    }, controller.signal);
    await expect(run).rejects.toBeDefined();
    expect(lines).toContain(release);
  });
});
