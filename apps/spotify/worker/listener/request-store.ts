import { Schema } from "effect";
import { CommandReceipt } from "../../shared/listener";
import { ReminderFailure } from "../../shared/reminders";
import { commandDeadline, guestLifetime, sessionLifetime } from "./config";
import type { ListenerConfig } from "./config";
import type { Cipher } from "./crypto";
import { Command } from "./gbfm-client";
import { parse } from "./http";
import type { Session } from "./session";

const RequestRow = Schema.Struct({
  request_id: Schema.String,
  input_digest: Schema.String,
  command_ciphertext: Schema.String,
  outcome_ciphertext: Schema.NullOr(Schema.String),
  outcome: Schema.NullOr(Schema.Literals(["acknowledged", "rejected"])),
  replay_until: Schema.Int,
  attempt_deadline: Schema.NullOr(Schema.Int),
});
export type RequestRow = typeof RequestRow.Type;

const active = `EXISTS (
  SELECT 1 FROM listener_sessions AS session
  WHERE session.id = listener_reminder_requests.session_id
    AND session.generation = listener_reminder_requests.generation
    AND session.expires_at > ? AND session.grant_ciphertext IS NOT NULL
    AND (session.refresh_deadline IS NULL OR session.refresh_deadline > ?)
)`;

const scope = "request_id = ? AND session_id = ? AND generation = ?";

export const replayUntil = (now: number) => now + guestLifetime - 60_000;

export function requestStore(config: ListenerConfig, cipher: Cipher, session: Session) {
  const context = (state: "command" | "outcome", requestId: string) =>
    JSON.stringify([
      state,
      config.issuer,
      config.resource,
      config.clientId,
      session.id,
      session.generation,
      requestId,
    ]);

  return {
    async find(requestId: string, now: number) {
      const row = await config.db
        .prepare(`
        SELECT request_id, input_digest, command_ciphertext, outcome_ciphertext, outcome, replay_until, attempt_deadline
        FROM listener_reminder_requests WHERE ${scope} AND expires_at > ?
      `)
        .bind(requestId, session.id, session.generation, now)
        .first();
      return row ? Schema.decodeUnknownSync(RequestRow)(row) : undefined;
    },
    async reserve(command: Command, digest: string, attempt: string, now: number) {
      const requestId = command.input.requestId;
      const ciphertext = await cipher.seal(context("command", requestId), JSON.stringify(command));
      const result = await config.db
        .prepare(`
        INSERT INTO listener_reminder_requests
          (request_id, session_id, generation, input_digest, command_ciphertext, replay_until,
           expires_at, attempt, attempt_deadline)
        SELECT ?, id, generation, ?, ?, ?, ?, ?, ?
        FROM listener_sessions WHERE id = ? AND generation = ? AND expires_at > ?
          AND grant_ciphertext IS NOT NULL AND (refresh_deadline IS NULL OR refresh_deadline > ?)
        ON CONFLICT (request_id) DO NOTHING
      `)
        .bind(
          requestId,
          digest,
          ciphertext,
          replayUntil(now),
          now + sessionLifetime,
          attempt,
          now + commandDeadline,
          session.id,
          session.generation,
          now,
          now,
        )
        .run();
      return result.meta.changes === 1;
    },
    async claim(row: RequestRow, attempt: string, now: number) {
      const result = await config.db
        .prepare(`
        UPDATE listener_reminder_requests SET attempt = ?, attempt_deadline = ?
        WHERE ${scope} AND outcome IS NULL AND replay_until > ? AND expires_at > ?
          AND (attempt_deadline IS NULL OR attempt_deadline <= ?) AND ${active}
      `)
        .bind(
          attempt,
          now + commandDeadline,
          row.request_id,
          session.id,
          session.generation,
          now,
          now,
          now,
          now,
          now,
        )
        .run();
      return result.meta.changes === 1;
    },
    async command(row: RequestRow) {
      const payload = await cipher.open(context("command", row.request_id), row.command_ciphertext);
      const command = parse(Schema.fromJsonString(Command), payload);
      if (!command || command.input.requestId !== row.request_id) {
        throw new Error("Invalid stored reminder command");
      }
      return command;
    },
    async outcome(row: RequestRow) {
      if (row.outcome === null || row.outcome_ciphertext === null) {
        return undefined;
      }
      const payload = await cipher.open(context("outcome", row.request_id), row.outcome_ciphertext);
      if (row.outcome === "acknowledged") {
        const receipt = Schema.decodeUnknownSync(Schema.fromJsonString(CommandReceipt))(payload);
        if (receipt.requestId !== row.request_id) {
          throw new Error("Invalid stored reminder receipt");
        }
        return { value: receipt };
      }
      return { failure: Schema.decodeUnknownSync(Schema.fromJsonString(ReminderFailure))(payload) };
    },
    async finish(
      requestId: string,
      attempt: string,
      outcome: { readonly value: CommandReceipt } | { readonly failure: ReminderFailure },
      now: number,
    ) {
      const disposition = "value" in outcome ? "acknowledged" : "rejected";
      const ciphertext = await cipher.seal(
        context("outcome", requestId),
        JSON.stringify("value" in outcome ? outcome.value : outcome.failure),
      );
      const result = await config.db
        .prepare(`
        UPDATE listener_reminder_requests
        SET outcome = ?, outcome_ciphertext = ?, attempt = NULL, attempt_deadline = NULL
        WHERE ${scope} AND attempt = ? AND outcome IS NULL AND expires_at > ? AND ${active}
      `)
        .bind(
          disposition,
          ciphertext,
          requestId,
          session.id,
          session.generation,
          attempt,
          now,
          now,
          now,
        )
        .run();
      return result.meta.changes === 1;
    },
    async release(requestId: string, attempt: string) {
      await config.db
        .prepare(`
        UPDATE listener_reminder_requests SET attempt = NULL, attempt_deadline = NULL
        WHERE ${scope} AND attempt = ? AND outcome IS NULL
      `)
        .bind(requestId, session.id, session.generation, attempt)
        .run();
    },
  };
}

export type RequestStore = ReturnType<typeof requestStore>;
