import { Effect, Result, Schema } from "effect";
import { AuthRedirect, CommandReceipt, ListenerSession } from "../../shared/listener";
import type {
  AuthStart,
  CancelReminder,
  CreateReminder,
  RescheduleReminder,
  TargetInput,
} from "../../shared/listener";
import {
  ListeningReminderPage,
  MusicTarget,
  ReminderFailure,
  strict,
} from "../../shared/reminders";

export type ReminderResult<A> = Result.Result<A, ReminderFailure>;

type RequestOptions = { readonly signal: AbortSignal };
type CommandInput = CreateReminder | RescheduleReminder | CancelReminder;
type ListenerInput = CommandInput | AuthStart | TargetInput | Record<string, never>;

export function reminderClient(fetcher: typeof fetch, { signal }: RequestOptions) {
  function request<A>(
    schema: Schema.Decoder<A>,
    path: string,
    post?: { readonly csrfToken: string; readonly body: ListenerInput },
    requestId?: string,
  ): Promise<ReminderResult<A>> {
    const uncertain: ReminderFailure = requestId
      ? { kind: "outcome_unknown", requestId }
      : { kind: "unavailable" };
    return Effect.tryPromise({
      try: async () => {
        const headers = new Headers({ Accept: "application/json" });
        if (post) {
          headers.set("Content-Type", "application/json");
          headers.set("X-CSRF-Token", post.csrfToken);
        }
        const response = await fetcher(path, {
          method: post ? "POST" : "GET",
          headers,
          body: post ? JSON.stringify(post.body) : null,
          credentials: "same-origin",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
        });
        const json: unknown = await response.json();
        if (!response.ok) {
          const parsed = Schema.decodeUnknownSync(ReminderFailure, strict)(json);
          if (parsed.kind === "unavailable" || parsed.kind === "outcome_unknown") {
            return Result.fail(requestId ? uncertain : parsed);
          }
          return Result.fail(parsed);
        }
        return Result.succeed(Schema.decodeUnknownSync(schema, strict)(json));
      },
      catch: () => uncertain,
    }).pipe(
      Effect.catch((error) => Effect.succeed(Result.fail(error))),
      Effect.runPromise,
    );
  }

  function command(path: string, csrfToken: string, body: CommandInput) {
    return request(CommandReceipt, path, { csrfToken, body }, body.requestId);
  }

  return {
    session: () => request(ListenerSession, "/api/listener/session"),
    connect: (csrfToken: string, body: AuthStart) =>
      request(AuthRedirect, "/api/auth/gbfm/start", { csrfToken, body }),
    disconnect: (csrfToken: string) =>
      request(ListenerSession, "/api/auth/gbfm/disconnect", { csrfToken, body: {} }),
    target: (csrfToken: string, url: string) =>
      request(MusicTarget, "/api/listener/music-target", { csrfToken, body: { url } }),
    page: (cursor: string | null) => {
      const params = new URLSearchParams({ view: "upcoming", limit: "20" });
      if (cursor !== null) {
        params.set("cursor", cursor);
      }
      return request(ListeningReminderPage, `/api/listener/reminders?${params}`);
    },
    create: (csrfToken: string, body: CreateReminder) =>
      command("/api/listener/reminders", csrfToken, body),
    reschedule: (csrfToken: string, id: string, body: RescheduleReminder) =>
      command(`/api/listener/reminders/${encodeURIComponent(id)}/reschedule`, csrfToken, body),
    cancel: (csrfToken: string, id: string, body: CancelReminder) =>
      command(`/api/listener/reminders/${encodeURIComponent(id)}/cancel`, csrfToken, body),
    receipt: (requestId: string) =>
      request(
        CommandReceipt,
        `/api/listener/requests/${encodeURIComponent(requestId)}`,
        undefined,
        requestId,
      ),
  };
}

export type ReminderClient = ReturnType<typeof reminderClient>;

export function connectionRequired(kind: ReminderFailure["kind"]) {
  return kind === "connect_required" || kind === "permission_required";
}

export function failureMessage(failure: ReminderFailure) {
  switch (failure.kind) {
    case "connect_required":
      return "Connect to goosebumps.fm to continue.";
    case "permission_required":
      return "Reconnect to goosebumps.fm to grant access to reminders.";
    case "verify_email":
      return "Verify your email on goosebumps.fm, then try again.";
    case "notifications_disabled":
      return "Check your notification settings on goosebumps.fm, then try again.";
    case "invalid_target":
      return "That link could not be verified. Check the link or paste a different one.";
    case "invalid_time":
      return "Choose a valid date and time in the future.";
    case "not_found":
      return "This reminder is no longer in Upcoming.";
    case "stale_revision":
      return "This reminder changed. Review the latest details before trying again.";
    case "delivery_started":
      return "Delivery has started. This reminder can no longer be changed.";
    case "expired_request":
      return "The request is too old to retry safely. Review Upcoming before scheduling again.";
    case "rate_limited":
      return `Too many requests. Try again in ${failure.retryAfterSeconds} seconds.`;
    case "unavailable":
      return "Reminders are unavailable right now. Try again.";
    case "outcome_unknown":
      return "We couldn’t confirm the change. Check its status or retry the same request.";
  }
}
