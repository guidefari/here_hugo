import { Schema } from "effect";
import { ReminderDraft, RequestId } from "../../shared/reminders";
import { reminderInstants } from "./time";

export const draftLifetime = 24 * 60 * 60 * 1000;
const draftKey = "listening-room.reminder-draft.v1";
const pendingKey = "listening-room.reminder-request.v1";

const PendingRequest = Schema.Struct({ requestId: RequestId, startedAt: Schema.Int });
export type PendingRequest = typeof PendingRequest.Type;

export function tabStorage(browser: Window) {
  return {
    get<A>(key: string, schema: Schema.Decoder<A>): A | null {
      try {
        const json: unknown = JSON.parse(browser.sessionStorage.getItem(key) ?? "null");
        const decoded = Schema.decodeUnknownOption(schema)(json);
        return decoded._tag === "Some" ? decoded.value : null;
      } catch {
        return null;
      }
    },
    set(key: string, value: ReminderDraft | PendingRequest | null) {
      try {
        if (value) {
          browser.sessionStorage.setItem(key, JSON.stringify(value));
        } else {
          browser.sessionStorage.removeItem(key);
        }
        return true;
      } catch {
        return false;
      }
    },
  };
}

type TabStorage = ReturnType<typeof tabStorage>;

export function draftStore(storage: TabStorage) {
  return {
    read(now: number): ReminderDraft | null {
      const draft = storage.get(draftKey, ReminderDraft);
      if (
        draft &&
        draft.expiresAt > now &&
        draft.expiresAt <= now + draftLifetime &&
        reminderInstants(draft.localDateTime, draft.timeZone).includes(draft.reminderDate)
      ) {
        return draft;
      }
      storage.set(draftKey, null);
      return null;
    },
    write(draft: ReminderDraft | null) {
      return storage.set(draftKey, draft);
    },
  };
}

export function pendingStore(storage: TabStorage) {
  return {
    read(): PendingRequest | null {
      return storage.get(pendingKey, PendingRequest);
    },
    write(request: PendingRequest | null) {
      storage.set(pendingKey, request);
    },
  };
}
