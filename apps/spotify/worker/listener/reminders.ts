import type {
  CancelReminder,
  CommandReceipt,
  CreateReminder,
  RescheduleReminder,
} from "../../shared/listener";
import type { MusicTarget, ReminderFailure } from "../../shared/reminders";
import type { Runtime } from "./config";
import { digest } from "./crypto";
import type { Command, gbfmClient } from "./gbfm-client";
import { connectRequired, notFound } from "./http";
import type { Result } from "./http";
import { replayUntil } from "./request-store";
import type { RequestRow, RequestStore } from "./request-store";

export type Intent =
  | { readonly operation: "create"; readonly input: CreateReminder }
  | {
      readonly operation: "reschedule";
      readonly input: RescheduleReminder;
      readonly reminderId: string;
    }
  | { readonly operation: "cancel"; readonly input: CancelReminder; readonly reminderId: string };

type Client = ReturnType<typeof gbfmClient>;
type ResolveTarget = (url: string) => Promise<MusicTarget | null>;
const expired: ReminderFailure = { kind: "expired_request" };
const conflict: ReminderFailure = { kind: "stale_revision" };
const invalidTime: ReminderFailure = { kind: "invalid_time" };
const invalidTarget: ReminderFailure = { kind: "invalid_target" };

function unknown(requestId: string): Result<never> {
  return { failure: { kind: "outcome_unknown", requestId } };
}

function safeUrl(raw: string) {
  const url = raw.length <= 4096 ? URL.parse(raw) : null;
  return url?.protocol === "https:" && !url.username && !url.password ? url.href : null;
}

function normalize(intent: Intent): Intent {
  const requestId = intent.input.requestId.toLowerCase();
  if (intent.operation === "cancel") {
    return {
      operation: "cancel",
      reminderId: intent.reminderId,
      input: { requestId, expectedRevision: intent.input.expectedRevision },
    };
  }
  const reminderDate = new Date(intent.input.reminderDate).toISOString();
  if (intent.operation === "reschedule") {
    return {
      operation: "reschedule",
      reminderId: intent.reminderId,
      input: { requestId, expectedRevision: intent.input.expectedRevision, reminderDate },
    };
  }
  const url = intent.input.url.trim();
  const notes = intent.input.notes?.trim() || null;
  return { operation: "create", input: { requestId, url, reminderDate, notes } };
}

async function prepare(
  intent: Intent,
  resolveTarget: ResolveTarget,
  now: () => number,
): Promise<Result<Command>> {
  const { requestId } = intent.input;
  if (intent.operation === "cancel") {
    return {
      value: {
        operation: "cancel_music_reminder",
        input: {
          requestId,
          reminderId: intent.reminderId,
          expectedRevision: intent.input.expectedRevision,
        },
      },
    };
  }
  const { reminderDate } = intent.input;
  if (Date.parse(reminderDate) <= now()) {
    return { failure: invalidTime };
  }
  if (intent.operation === "reschedule") {
    return {
      value: {
        operation: "reschedule_music_reminder",
        input: {
          requestId,
          reminderId: intent.reminderId,
          expectedRevision: intent.input.expectedRevision,
          reminderDate,
        },
      },
    };
  }

  const target = await resolveTarget(intent.input.url);
  if (!target) {
    return { failure: invalidTarget };
  }
  const musicTitle = target.title.trim();
  const artistName = target.artistName.trim();
  const musicUrl = safeUrl(target.url);
  const albumCoverUrl = target.artworkUrl && safeUrl(target.artworkUrl);
  if (
    !musicUrl ||
    !musicTitle ||
    musicTitle.length > 500 ||
    !artistName ||
    artistName.length > 500
  ) {
    return { failure: invalidTarget };
  }
  if (Date.parse(reminderDate) <= now()) {
    return { failure: invalidTime };
  }
  return {
    value: {
      operation: "create_music_reminder",
      input: {
        requestId,
        musicTitle,
        artistName,
        musicUrl,
        reminderDate,
        albumCoverUrl: albumCoverUrl || null,
        notes: intent.input.notes,
      },
    },
  };
}

export function reminderRequests(
  store: RequestStore,
  client: Client,
  runtime: Runtime,
  resolveTarget: ResolveTarget,
  stillConnected: () => Promise<boolean>,
  browserToken: string,
) {
  async function report(row: RequestRow, command: Command): Promise<Result<CommandReceipt>> {
    const authorization = await client.authorizeReceipt(command.operation);
    if ("failure" in authorization) {
      return authorization;
    }
    if (!(await stillConnected())) {
      return { failure: connectRequired };
    }
    const outcome = await store.outcome(row);
    if (outcome) {
      return outcome;
    }
    return row.replay_until <= runtime.now() ? { failure: expired } : unknown(row.request_id);
  }

  async function send(
    command: Command,
    attempt: string,
    validUntil: number,
  ): Promise<Result<CommandReceipt>> {
    const requestId = command.input.requestId;
    if (runtime.now() >= validUntil) {
      return { failure: expired };
    }
    const result = await client.command(command);
    try {
      if ("failure" in result) {
        if (result.failure.kind === "unavailable") {
          await store.release(requestId, attempt);
          return unknown(requestId);
        }
        if (
          result.failure.kind === "rate_limited" ||
          result.failure.kind === "connect_required" ||
          result.failure.kind === "permission_required"
        ) {
          await store.release(requestId, attempt);
          return result;
        }
      }
      if (await store.finish(requestId, attempt, result, runtime.now())) {
        return result;
      }
      return (await stillConnected()) ? unknown(requestId) : { failure: connectRequired };
    } catch {
      return unknown(requestId);
    }
  }

  async function replay(
    row: RequestRow,
    inputDigest: string,
    attempt: string,
  ): Promise<Result<CommandReceipt>> {
    if (row.input_digest !== inputDigest) {
      return { failure: conflict };
    }
    const command = await store.command(row);
    const now = runtime.now();
    if (
      row.outcome !== null ||
      row.replay_until <= now ||
      (row.attempt_deadline !== null && row.attempt_deadline > now)
    ) {
      return report(row, command);
    }
    if (!(await store.claim(row, attempt, now))) {
      const current = await store.find(row.request_id, runtime.now());
      if (current) {
        return report(current, command);
      }
      return { failure: connectRequired };
    }
    return send(command, attempt, row.replay_until);
  }

  return {
    async status(requestId: string) {
      const row = await store.find(requestId.toLowerCase(), runtime.now());
      if (!row) {
        return { failure: notFound };
      }
      return report(row, await store.command(row));
    },
    async submit(raw: Intent): Promise<Result<CommandReceipt>> {
      const normalized = normalize(raw);
      const {
        input: { requestId },
      } = normalized;
      const inputDigest = await digest(JSON.stringify(["intent", browserToken, normalized]));
      const row = await store.find(requestId, runtime.now());
      const attempt = crypto.randomUUID();
      if (row) {
        return replay(row, inputDigest, attempt);
      }

      const prepared = await prepare(normalized, resolveTarget, runtime.now);
      if ("failure" in prepared) {
        return prepared;
      }
      const now = runtime.now();
      if (await store.reserve(prepared.value, inputDigest, attempt, now)) {
        return send(prepared.value, attempt, replayUntil(now));
      }
      const concurrent = await store.find(requestId, runtime.now());
      if (concurrent) {
        return replay(concurrent, inputDigest, attempt);
      }
      return (await stillConnected()) ? { failure: expired } : { failure: connectRequired };
    },
  };
}
