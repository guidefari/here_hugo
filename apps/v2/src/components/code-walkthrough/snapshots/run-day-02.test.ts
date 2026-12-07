import { describe, expect, it } from "vitest";
import { snapshots } from "./index";
import { snapshotRunner } from "./run-snapshot";

const output = snapshotRunner();

const scenarios = (lines: ReadonlyArray<string>) =>
  lines
    .join("\n")
    .split(/\n(?=\[\d+\.\d{2}s\] scenario: )/)
    .map((block) => block.split("\n"));

const summary = (lines: ReadonlyArray<string>) => {
  const last = lines.at(-1) ?? "";
  const match =
    /\] (completed|cancelled)(?: after (\d+) request\(s\))?, (?:(\d+\.\d{2})s after the user left|before the user left)$/.exec(
      last,
    );
  if (!match) {
    throw new Error(`No summary in ${last}`);
  }
  return {
    outcome: match[1],
    requests: Number(match[2] ?? 0),
    afterLeaving: Number(match[3] ?? 0),
  };
};

const day02 = snapshots.filter(({ id }) => id.startsWith("day-02/"));

const expected: Readonly<
  Record<
    string,
    ReadonlyArray<{
      readonly outcome: string;
      readonly requests: number;
      readonly settles: "at once" | "late";
    }>
  >
> = {
  "day-02/01-jittered-retry": [{ outcome: "completed", requests: 3, settles: "at once" }],
  "day-02/02-ignores-abort": [{ outcome: "completed", requests: 2, settles: "late" }],
  "day-02/03-signal-on-fetch": [
    { outcome: "cancelled", requests: 1, settles: "at once" },
    { outcome: "cancelled", requests: 1, settles: "late" },
  ],
  "day-02/04-signal-on-sleep": [
    { outcome: "cancelled", requests: 1, settles: "at once" },
    { outcome: "cancelled", requests: 1, settles: "at once" },
  ],
  "day-02/05-effect-interruption": [
    { outcome: "cancelled", requests: 1, settles: "at once" },
    { outcome: "cancelled", requests: 1, settles: "at once" },
  ],
  "day-02/06-cancel-import": [{ outcome: "cancelled", requests: 0, settles: "at once" }],
  "day-02/07-cancel-batch": [{ outcome: "cancelled", requests: 2, settles: "at once" }],
  "day-02/08-cancel-refresh": [
    { outcome: "cancelled", requests: 1, settles: "at once" },
    { outcome: "cancelled", requests: 1, settles: "at once" },
  ],
};

describe("running Day 2 snapshots under Node", () => {
  it("covers every Day 2 snapshot", () => {
    expect(day02.map(({ id }) => id)).toEqual(Object.keys(expected));
  });

  it.concurrent.each(day02)(
    "$id settles when its story says",
    async (snapshot) => {
      const lines = await output(snapshot.id);
      expect(lines.every((line) => /^\[\d+\.\d{2}s\] /.test(line))).toBe(true);
      const results = scenarios(lines).map(summary);
      expect(
        results.map(({ outcome, requests, afterLeaving }) => ({
          outcome,
          requests,
          settles: afterLeaving < 0.5 ? "at once" : "late",
        })),
      ).toEqual(expected[snapshot.id]);
    },
    20_000,
  );

  it.concurrent("a sleep without the signal still sends request 2 after the user leaves", async () => {
    const lines = await output("day-02/02-ignores-abort");
    expect(lines.findIndex((line) => line.includes("request 2 sent"))).toBeGreaterThan(
      lines.findIndex((line) => line.includes("user leaves")),
    );
  });

  it.concurrent("the import never starts saveTracks", async () => {
    const lines = await output("day-02/06-cancel-import");
    expect(lines.some((line) => line.includes("validateTracks: interrupted"))).toBe(true);
    expect(lines.some((line) => line.includes("saveTracks"))).toBe(false);
  });

  it.concurrent("the queued product is never requested", async () => {
    const lines = await output("day-02/07-cancel-batch");
    expect(lines.filter((line) => line.includes(" aborted"))).toHaveLength(2);
    expect(lines.some((line) => line.includes("/api/products/3"))).toBe(false);
  });
});
