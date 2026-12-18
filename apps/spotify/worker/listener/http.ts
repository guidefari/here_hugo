import { Option, Schema } from "effect";
import type { ReminderFailure } from "../../shared/reminders";

export type Result<T> = { readonly value: T } | { readonly failure: ReminderFailure };

export const unavailable: ReminderFailure = { kind: "unavailable" };
export const connectRequired: ReminderFailure = { kind: "connect_required" };
export const permissionRequired: ReminderFailure = { kind: "permission_required" };
export const notFound: ReminderFailure = { kind: "not_found" };

export const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

const status = {
  connect_required: 401,
  permission_required: 403,
  verify_email: 403,
  notifications_disabled: 403,
  invalid_target: 400,
  invalid_time: 400,
  not_found: 404,
  stale_revision: 409,
  delivery_started: 409,
  expired_request: 410,
  rate_limited: 429,
  unavailable: 503,
  outcome_unknown: 503,
} satisfies Record<ReminderFailure["kind"], number>;

export function reject(failure: ReminderFailure, statusOverride?: number) {
  const responseHeaders = new Headers(headers);
  if (failure.kind === "rate_limited") {
    responseHeaders.set("Retry-After", String(failure.retryAfterSeconds));
  }
  return Response.json(failure, {
    status: statusOverride ?? status[failure.kind],
    headers: responseHeaders,
  });
}

export async function boundedText(message: Request | Response, maxBytes: number) {
  const length = message.headers.get("content-length");
  if (length !== null && Number(length) > maxBytes) {
    await message.body?.cancel().catch(() => undefined);
    return null;
  }
  const reader = message.body?.getReader();
  if (!reader) {
    return null;
  }
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let lengthRead = 0;
  let text = "";
  try {
    for (;;) {
      const item = await reader.read();
      if (item.done) {
        return text + decoder.decode();
      }
      lengthRead += item.value.byteLength;
      if (lengthRead > maxBytes) {
        return null;
      }
      text += decoder.decode(item.value, { stream: true });
    }
  } catch {
    return null;
  } finally {
    void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

const json = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Json));

export const parseJson = (text: string | null) => Option.getOrUndefined(json(text));

export function parse<A>(schema: Schema.Decoder<A>, value: unknown): A | undefined {
  return Option.getOrUndefined(
    Schema.decodeUnknownOption(schema, { onExcessProperty: "error" })(value),
  );
}

export async function body<A>(request: Request, schema: Schema.Decoder<A>) {
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json"
  ) {
    return undefined;
  }
  return parse(schema, parseJson(await boundedText(request, 12 * 1024)));
}
