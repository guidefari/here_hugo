import { expect, it } from "vitest";
import { checkCollectors, reporter, reportScan } from "./collectors";

const minute = 60_000;
function fixture() {
  const data = new Map<string, string>();
  const alerts: Array<string> = [];
  const store = {
    get: async (keys: Array<string>) => new Map(keys.map((key) => [key, data.get(key) ?? null])),
    put: async (key: string, value: string) => {
      data.set(key, value);
    },
  };
  const report = (at: number) => reporter(store, at * minute);
  const check = (at: number) =>
    checkCollectors(store, at * minute, async (kind, _reason, _at, name) => {
      alerts.push(`${name}:${kind}`);
    });
  const healthy = async (at: number) => {
    const mark = report(at);
    await Promise.all([mark("playback"), mark("recent"), mark("likes"), mark("playlist")]);
  };
  return { report, check, healthy, alerts };
}

it("reports Apple staleness independently of idle Spotify polls and recovers once", async () => {
  const { check, healthy, report, alerts } = fixture();
  await check(0);
  await healthy(1);
  for (const at of [5, 6, 7, 8]) {
    await report(at)("playback");
    await check(at);
    await check(at);
  }
  expect(alerts).toEqual(["Apple recent collection:down"]);
  await healthy(9);
  await check(9);
  await check(10);
  expect(alerts).toEqual(["Apple recent collection:down", "Apple recent collection:recovered"]);
});

it("detects a stuck batch independently of successful polls and prior publications", async () => {
  const { check, healthy, report, alerts } = fixture();
  await check(0);
  await reportScan(report(1), "spotify", "published");
  await reportScan(report(2), "spotify", "staged");
  await reportScan(report(77), "spotify", "polled");
  await healthy(77);
  await check(77);
  await check(78);
  expect(alerts).toEqual(["Spotify rolling library checks:down"]);
  await reportScan(report(79), "spotify", "published");
  await check(79);
  expect(alerts.at(-1)).toBe("Spotify rolling library checks:recovered");
});

it("requires a full publication even if batches keep advancing", async () => {
  const { check, healthy, report, alerts } = fixture();
  await check(0);
  const at = 30 * 60;
  await healthy(at);
  const mark = report(at);
  await Promise.all([
    mark("artist"),
    mark("album"),
    mark("track"),
    mark("spotify"),
    mark("evidence", "progress"),
  ]);
  await check(at);
  await check(at + 1);
  expect(alerts).toEqual(["Private listening calculations:down"]);
  await report(at + 2)("evidence");
  await check(at + 2);
  expect(alerts.at(-1)).toBe("Private listening calculations:recovered");
});

it("warns on expiring grants even while recent polls still succeed", async () => {
  const { check, healthy, report, alerts } = fixture();
  await check(0);
  for (const at of [1, 2]) {
    await healthy(at);
    await report(at)("renewal");
    await check(at);
  }
  await healthy(3);
  await check(3);
  expect(alerts).toEqual(["Apple Music authorization:down", "Apple Music authorization:recovered"]);
});

it("allows a missed half-hourly Liked Songs poll before alerting", async () => {
  const { check, healthy, report, alerts } = fixture();
  await check(0);
  await healthy(3);
  for (const at of [63, 64, 78, 79]) {
    const mark = report(at);
    await Promise.all([mark("playback"), mark("recent"), mark("playlist")]);
    await check(at);
    expect(alerts).toEqual(at === 79 ? ["Spotify Liked Songs polling:down"] : []);
  }
});
