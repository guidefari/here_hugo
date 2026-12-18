import { Result } from "effect";
import type {
  CancelReminder,
  CommandReceipt,
  CreateReminder,
  RescheduleReminder,
} from "../../shared/listener";
import type { ReminderFailure } from "../../shared/reminders";
import type { ReminderClient, ReminderResult } from "./client";
import { draftLifetime } from "./draft";
import type { PendingRequest } from "./draft";

type Intent =
  | { readonly kind: "create"; readonly body: Omit<CreateReminder, "requestId"> }
  | {
      readonly kind: "reschedule";
      readonly id: string;
      readonly body: Omit<RescheduleReminder, "requestId">;
    }
  | {
      readonly kind: "cancel";
      readonly id: string;
      readonly body: Omit<CancelReminder, "requestId">;
    };

function unconfirmed(request: PendingRequest): ReminderFailure {
  return { kind: "outcome_unknown", requestId: request.requestId };
}

function terminal(failure: ReminderFailure, firstAttempt: boolean) {
  switch (failure.kind) {
    case "outcome_unknown":
    case "unavailable":
      return false;
    case "rate_limited":
    case "connect_required":
    case "permission_required":
    case "not_found":
      return firstAttempt;
    default:
      return true;
  }
}

export function reminderCommands(
  api: ReminderClient,
  store: { read(): PendingRequest | null; write(request: PendingRequest | null): void },
  now: () => number,
  uuid: () => string,
) {
  let pending = store.read();
  let replay: ((csrf: string) => Promise<ReminderResult<CommandReceipt>>) | null = null;
  let busy = false;
  let expired = false;

  function clear() {
    pending = null;
    replay = null;
    expired = false;
    store.write(null);
  }

  function settle(
    current: PendingRequest,
    result: ReminderResult<CommandReceipt>,
    firstAttempt: boolean,
  ) {
    if (pending !== current) {
      return Result.fail(unconfirmed(current));
    }
    if (Result.isSuccess(result)) {
      if (result.success.requestId !== current.requestId) {
        return Result.fail(unconfirmed(current));
      }
      clear();
    } else if (result.failure.kind === "expired_request") {
      expired = true;
      replay = null;
    } else if (terminal(result.failure, firstAttempt)) {
      clear();
    }
    return result;
  }

  async function send(
    current: PendingRequest,
    operation: () => Promise<ReminderResult<CommandReceipt>>,
    firstAttempt = false,
  ) {
    if (busy) {
      return Result.fail(unconfirmed(current));
    }
    busy = true;
    try {
      return settle(current, await operation(), firstAttempt);
    } finally {
      busy = false;
    }
  }

  return {
    get pending() {
      return pending !== null;
    },
    get canRetry() {
      return (
        replay !== null && !expired && pending !== null && pending.startedAt > now() - draftLifetime
      );
    },
    clear,
    async submit(intent: Intent, csrf: string) {
      if (pending) {
        return Result.fail(unconfirmed(pending));
      }
      if (busy) {
        return Result.fail<ReminderFailure>({ kind: "unavailable" });
      }
      const current = { requestId: uuid(), startedAt: now() };
      switch (intent.kind) {
        case "create": {
          const payload = { ...intent.body, requestId: current.requestId };
          replay = (csrf) => api.create(csrf, payload);
          break;
        }
        case "reschedule": {
          const payload = { ...intent.body, requestId: current.requestId };
          replay = (csrf) => api.reschedule(csrf, intent.id, payload);
          break;
        }
        case "cancel": {
          const payload = { ...intent.body, requestId: current.requestId };
          replay = (csrf) => api.cancel(csrf, intent.id, payload);
          break;
        }
      }
      const operation = replay;
      pending = current;
      store.write(current);
      return send(current, () => operation(csrf), true);
    },
    async retry(csrf: string) {
      if (!pending || !replay || expired || pending.startedAt <= now() - draftLifetime) {
        return Result.fail<ReminderFailure>({ kind: "expired_request" });
      }
      const operation = replay;
      return send(pending, () => operation(csrf));
    },
    async check() {
      if (!pending) {
        return Result.fail<ReminderFailure>({ kind: "not_found" });
      }
      const current = pending;
      return send(current, () => api.receipt(current.requestId));
    },
  };
}

export type ReminderCommands = ReturnType<typeof reminderCommands>;
