import { expect, it } from "vitest";
import { check, probe } from "./check";
import type { Monitor } from "./check";

it("verifies once, ignores transient and duplicate failures, then reports outage and recovery", async () => {
  let state: string | null = null;
  const alerts: Array<string> = [];
  const monitor: Monitor = {
    read: async () => state,
    save: async (value) => {
      state = value;
    },
    notify: async (kind) => {
      alerts.push(kind);
    },
  };
  for (const [minute, healthy] of [
    true,
    true,
    false,
    true,
    false,
    false,
    false,
    true,
    true,
  ].entries()) {
    await check(monitor, minute * 60_000, true, healthy);
    await check(monitor, minute * 60_000, true, healthy);
  }
  expect(alerts).toEqual(["online", "down", "recovered"]);
});

it("does not mark undelivered email as sent", async () => {
  const monitor: Monitor = {
    read: async () => JSON.stringify({ at: 0, status: "suspect" }),
    save: async () => {
      throw new Error("unexpected state change");
    },
    notify: async () => {
      throw new Error("mail failed");
    },
  };
  await expect(check(monitor, 60_000, false, true)).rejects.toThrow("mail failed");
});

it("rejects an unrelated homepage, redirects and stale history", async () => {
  expect(await probe("/", async () => new Response("placeholder"))).toBe(false);
  expect(await probe("/", async () => new Response("<title>Listening room</title>"))).toBe(true);
  expect(await probe("/api/health", async () => new Response(null, { status: 503 }))).toBe(false);
  expect(await probe("/api/health", async () => new Response(null, { status: 204 }))).toBe(true);
  expect(await probe("/", async () => new Response(null, { status: 302 }))).toBe(false);
});
