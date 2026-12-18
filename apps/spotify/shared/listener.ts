import { Schema } from "effect";
import { Instant, Notes, RequestId, Revision, WebLink } from "./reminders";

const draftId = Schema.NullOr(RequestId);
export const ListenerSession = Schema.Struct({
  connected: Schema.Boolean,
  csrfToken: Schema.NonEmptyString,
  draftId,
});
export type ListenerSession = typeof ListenerSession.Type;
export const AuthStart = Schema.Struct({
  draftId,
  returnTo: Schema.String.check(
    Schema.isPattern(
      /^#\/(upcoming|recent|playlists|(albums|artists|tracks)(\?month=\d{4}-(0[1-9]|1[0-2]))?)$/,
    ),
  ),
});
export type AuthStart = typeof AuthStart.Type;
export const AuthRedirect = Schema.Struct({ url: WebLink });
export type AuthRedirect = typeof AuthRedirect.Type;
export const TargetInput = Schema.Struct({ url: WebLink });
export type TargetInput = typeof TargetInput.Type;
export const CreateReminder = Schema.Struct({
  requestId: RequestId,
  url: WebLink,
  reminderDate: Instant,
  notes: Notes,
});
export type CreateReminder = typeof CreateReminder.Type;
export const CancelReminder = Schema.Struct({ requestId: RequestId, expectedRevision: Revision });
export type CancelReminder = typeof CancelReminder.Type;
export const RescheduleReminder = Schema.Struct({
  ...CancelReminder.fields,
  reminderDate: Instant,
});
export type RescheduleReminder = typeof RescheduleReminder.Type;
export const CommandReceipt = Schema.Struct({
  requestId: RequestId,
  reminderId: Schema.NonEmptyString,
});
export type CommandReceipt = typeof CommandReceipt.Type;
