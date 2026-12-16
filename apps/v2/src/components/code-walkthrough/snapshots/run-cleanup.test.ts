import { expect, it } from "vitest";
import { snapshotRunner } from "./run-snapshot";

const output = snapshotRunner();

it.each(["day-03/13-effect-cleanup", "day-03/14-typescript-cleanup"])(
  "%s interrupts work promptly and returns only after closing the session",
  async (id) => {
    const lines = await output(id);
    const eventTime = (event: string) => {
      const line = lines.find((entry) => entry.includes(event));
      if (!line) {
        throw new Error(`Missing event: ${event}`);
      }
      return Number(line.slice(1, line.indexOf("s]")));
    };
    const cancelled = eventTime("caller requests cancellation");
    const interrupted = eventTime("import interrupted");
    const closing = eventTime("closing session");
    const closed = eventTime("session closed");
    const returned = eventTime("caller returns: import cancelled");
    expect(interrupted - cancelled).toBeLessThan(0.2);
    expect(closing).toBeGreaterThanOrEqual(interrupted);
    expect(closed - closing).toBeGreaterThanOrEqual(0.95);
    expect(returned).toBeGreaterThanOrEqual(closed);
    expect(
      lines.filter((entry) => entry.includes("session closed")),
    ).toHaveLength(1);
    expect(lines.at(-1)).toContain("caller returns: import cancelled");
  },
  10_000,
);
