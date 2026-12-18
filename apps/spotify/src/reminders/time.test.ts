import { expect, it } from "vitest";
import { reminderInstants } from "./time";

it("requires a choice when local clocks repeat an hour", () => {
  expect(reminderInstants("2026-11-01T01:30", "America/New_York")).toEqual([
    "2026-11-01T05:30:00.000Z",
    "2026-11-01T06:30:00.000Z",
  ]);
});

it.each([
  ["2026-03-08T02:30", "America/New_York"],
  ["2026-02-29T09:00", "UTC"],
  ["2026-01-01T24:00", "UTC"],
  ["2026-01-01T09:00", "Unknown/City"],
])("rejects nonexistent or invalid local time %s in %s", (time, zone) => {
  expect(reminderInstants(time, zone)).toEqual([]);
});

it("handles a half-hour clock change and a non-hour base offset", () => {
  expect(reminderInstants("2026-04-05T01:45", "Australia/Lord_Howe")).toEqual([
    "2026-04-04T14:45:00.000Z",
    "2026-04-04T15:15:00.000Z",
  ]);
  expect(reminderInstants("2026-04-05T09:00", "Asia/Kathmandu")).toEqual([
    "2026-04-05T03:15:00.000Z",
  ]);
});
