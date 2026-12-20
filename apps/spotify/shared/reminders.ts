import { Schema } from "effect";

export const strict = { onExcessProperty: "error" } as const;
export const RequestId = Schema.String.check(Schema.isUUID(4));
export const Revision = Schema.Int.check(
  Schema.isBetween({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }),
);
export const Notes = Schema.NullOr(Schema.String.check(Schema.isMaxLength(2000)));
const StoredLink = Schema.String.check(
  Schema.isMaxLength(4096),
  Schema.makeFilter((value) => {
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
    } catch {
      return false;
    }
  }),
);
export const WebLink = StoredLink.check(Schema.isPattern(/^https:\/\//));
export const Instant = Schema.String.check(
  Schema.makeFilter((value) => {
    const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,3}))?Z$/.exec(value);
    if (!match) {
      return false;
    }
    const date = new Date(value);
    return (
      Number.isFinite(date.getTime()) &&
      date.toISOString() === `${match[1]}.${(match[2] ?? "").padEnd(3, "0")}Z`
    );
  }),
);

const display = {
  title: Schema.String,
  artistName: Schema.String,
  artworkUrl: Schema.NullOr(WebLink),
};
const kinds = ["track", "album", "artist", "playlist"] as const;
export const MusicTarget = Schema.Union([
  Schema.Struct({
    ...display,
    source: Schema.Literal("apple_music"),
    kind: Schema.Literals(["artist", "album", "track"]),
    providerId: Schema.String.check(Schema.isPattern(/^\d+$/)),
    url: WebLink,
  }).check(
    Schema.makeFilter((target) => {
      const path = target.kind === "track" ? "song" : target.kind;
      const parts = /^https:\/\/music\.apple\.com\/[a-z]{2}\/(song|artist|album)\/(\d+)$/.exec(
        target.url,
      );
      return parts?.[1] === path && parts[2] === target.providerId;
    }),
  ),
  Schema.Struct({
    ...display,
    source: Schema.Literal("spotify"),
    kind: Schema.Literals(kinds),
    providerId: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9]{22}$/)),
    url: WebLink,
  }).check(
    Schema.makeFilter(
      (target) => target.url === `https://open.spotify.com/${target.kind}/${target.providerId}`,
    ),
  ),
  Schema.Struct({
    ...display,
    source: Schema.Literal("gbfm"),
    kind: Schema.Literals([...kinds, "audio"]),
    entityId: Schema.NonEmptyString,
    url: WebLink.check(
      Schema.makeFilter((value) =>
        ["goosebumps.fm", "www.goosebumps.fm"].includes(new URL(value).host),
      ),
    ),
  }),
]);
export type MusicTarget = typeof MusicTarget.Type;

export const ReminderDraft = Schema.Struct({
  draftId: RequestId,
  target: MusicTarget,
  localDateTime: Schema.NonEmptyString,
  timeZone: Schema.NonEmptyString,
  reminderDate: Instant,
  notes: Notes,
  expiresAt: Schema.Int,
});
export type ReminderDraft = typeof ReminderDraft.Type;

export const ListeningReminder = Schema.Struct({
  ...display,
  id: Schema.NonEmptyString,
  musicUrl: StoredLink,
  artworkUrl: Schema.NullOr(StoredLink),
  reminderDate: Instant,
  commandRevision: Revision,
  delivery: Schema.Union([
    Schema.Struct({
      state: Schema.Literals(["scheduled", "sending", "sent", "failed", "cancelled"]),
    }),
    Schema.Struct({
      state: Schema.Literal("paused"),
      reason: Schema.Literals([
        "verify_email",
        "notifications_disabled",
        "recipient_suppressed",
        "account_unavailable",
      ]),
    }),
  ]),
  canReschedule: Schema.Boolean,
  canCancel: Schema.Boolean,
});
export type ListeningReminder = typeof ListeningReminder.Type;
export const ListeningReminderPage = Schema.Struct({
  deliveryEligibility: Schema.Literals(["allowed", "verify_email", "notifications_disabled"]),
  reminders: Schema.Array(ListeningReminder).check(Schema.isMaxLength(50)),
  nextCursor: Schema.NullOr(Schema.NonEmptyString),
});
export type ListeningReminderPage = typeof ListeningReminderPage.Type;

export const ReminderFailure = Schema.Union([
  Schema.Struct({
    kind: Schema.Literals([
      "connect_required",
      "permission_required",
      "verify_email",
      "notifications_disabled",
      "invalid_target",
      "invalid_time",
      "not_found",
      "stale_revision",
      "delivery_started",
      "expired_request",
      "unavailable",
    ]),
  }),
  Schema.Struct({
    kind: Schema.Literal("rate_limited"),
    retryAfterSeconds: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  }),
  Schema.Struct({ kind: Schema.Literal("outcome_unknown"), requestId: RequestId }),
]);
export type ReminderFailure = typeof ReminderFailure.Type;
