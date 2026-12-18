import { Schema } from "effect";
import { expect, it } from "vitest";
import { AuthStart, CreateReminder, RescheduleReminder } from "./listener";
import { ListeningReminderPage, MusicTarget, strict } from "./reminders";

const requestId = "4d910601-9e99-4bf3-9b18-b9ef79ff1cf6";
const url = "https://open.spotify.com/track/1234567890123456789012";
const reminderDate = "2027-01-01T00:00:00.000Z";

it("accepts only visitor intent, never recipient or authority", () => {
  const decode = Schema.decodeUnknownOption(CreateReminder, strict);
  const input = { requestId, url, reminderDate, notes: null };
  expect(decode(input)._tag).toBe("Some");
  for (const extra of [
    { owner: "other" },
    { email: "a@example.org" },
    { requestId: "new" },
    { reminderDate: "2027-02-29T00:00:00Z" },
    { notes: "x".repeat(2001) },
  ]) {
    expect(decode({ ...input, ...extra })._tag).toBe("None");
  }
  expect(Schema.is(RescheduleReminder)({ requestId, reminderDate, expectedRevision: 0 })).toBe(
    false,
  );
  expect(Schema.is(AuthStart)({ draftId: null, returnTo: "//example.org" })).toBe(false);
});

it("rejects a track substituted for a requested album", () => {
  const target = {
    source: "spotify",
    kind: "track",
    providerId: url.slice(-22),
    url,
    title: "One",
    artistName: "Two",
    artworkUrl: null,
  };
  expect(Schema.is(MusicTarget)(target)).toBe(true);
  expect(Schema.is(MusicTarget)({ ...target, kind: "album" })).toBe(false);
});

it("decodes a held row without leaking recipient details", () => {
  const row = {
    id: requestId,
    title: "One",
    artistName: "Two",
    musicUrl: url,
    artworkUrl: null,
    reminderDate,
    commandRevision: 1,
    delivery: { state: "paused", reason: "verify_email" },
    canCancel: true,
    canReschedule: false,
  };
  const page = { deliveryEligibility: "verify_email", reminders: [row], nextCursor: null };
  const decode = Schema.decodeUnknownOption(ListeningReminderPage, strict);
  expect(decode(page)._tag).toBe("Some");
  const legacy = { ...row, musicUrl: "http://example.org/old" };
  expect(decode({ ...page, reminders: [legacy] })._tag).toBe("Some");
  expect(
    Schema.is(CreateReminder)({ url: legacy.musicUrl, requestId, reminderDate, notes: null }),
  ).toBe(false);
  expect(decode({ ...page, reminders: [{ ...row, email: "private@example.org" }] })._tag).toBe(
    "None",
  );
});
