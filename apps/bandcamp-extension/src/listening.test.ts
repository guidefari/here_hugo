import { qualifiesForScrobble } from "@planetaryescape/opensound";
import { expect, it } from "vitest";
import { advance, counts, countsAt, trackIdOf } from "./listening";
import type { Listen, Moment } from "./listening";

const at = (mediaMs: number, clockMs: number, audible = true): Moment => ({
  mediaMs,
  clockMs,
  audible,
});
const start: Listen = {
  id: "one",
  trackId: "1",
  startedAt: 0,
  durationMs: 396_656,
  listenedMs: 0,
  last: at(0, 0),
};
const heard = (...moments: Array<Moment>) => moments.reduce(advance, start).listenedMs;

it("finds the track in every Bandcamp stream address", () => {
  expect(trackIdOf("https://t4.bcbits.com/stream/358a/mp3-128/3899650420?p=0&ts=1")).toBe(
    "3899650420",
  );
  expect(
    trackIdOf("https://bandcamp.com/stream_redirect?enc=mp3-128&track_id=585939255&ts=1"),
  ).toBe("585939255");
});

it.each([
  "",
  "blob:https://bandcamp.com/1",
  "https://evilbandcamp.com/stream/1",
  "https://bandcamp.com/x",
])("ignores %s", (source) => {
  expect(trackIdOf(source)).toBeNull();
});

it("adds up only time spent playing", () => {
  expect(heard(at(70_000, 70_000), at(70_000, 370_000), at(130_000, 430_000))).toBe(130_000);
});

it("gives no credit for skipping ahead or back", () => {
  expect(heard(at(1000, 1000), at(91_000, 1250), at(92_000, 2250))).toBe(2250);
  expect(heard(at(60_000, 60_000), at(0, 60_250), at(1000, 61_250))).toBe(61_000);
});

it("does not count muted playback", () => {
  expect(heard(at(1000, 1000, false), at(2000, 2000, false), at(3000, 3000), at(4000, 4000))).toBe(
    1000,
  );
});

it("counts at half the track or four minutes, never for clips", () => {
  expect(countsAt(396_000)).toBe(198_000);
  expect(countsAt(900_000)).toBe(240_000);
  expect(countsAt(30_000)).toBeNull();
  expect(counts({ durationMs: 396_000, listenedMs: 197_999 })).toBe(false);
  expect(counts({ durationMs: 396_000, listenedMs: 198_000 })).toBe(true);
});

it("agrees with the rule the Listening room enforces", () => {
  for (const durationMs of [29_999, 30_000, 30_001, 61_001, 396_656, 479_999, 480_001, 900_000]) {
    for (const listenedMs of [0, 15_000, 15_001, 30_500, 30_501, 198_328, 239_999, 240_000]) {
      const listen = { durationMs, listenedMs };
      expect([listen, counts(listen)]).toEqual([
        listen,
        qualifiesForScrobble(durationMs, listenedMs) === true,
      ]);
    }
  }
});
