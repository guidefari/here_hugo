import { Option, Schema } from "effect";
import { Instant, ListeningReminderPage, RequestId, Revision } from "../../shared/reminders";
import type { ReminderFailure } from "../../shared/reminders";
import { networkDeadline } from "./config";
import type { ListenerConfig, Runtime } from "./config";
import {
  boundedText,
  connectRequired,
  notFound,
  parse,
  parseJson,
  permissionRequired,
  unavailable,
} from "./http";
import type { Result } from "./http";

const protocolVersion = "2026-07-28";
const ToolResult = Schema.Struct({
  isError: Schema.optionalKey(Schema.Boolean),
  structuredContent: Schema.optionalKey(Schema.Unknown),
  content: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        type: Schema.String,
        text: Schema.optionalKey(Schema.String),
      }),
    ),
  ),
});
const Envelope = Schema.Struct({
  jsonrpc: Schema.Literal("2.0"),
  id: Schema.String,
  result: ToolResult,
});
const ToolError = Schema.Struct({
  code: Schema.String,
  message: Schema.String,
  retryAfterSeconds: Schema.optionalKey(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 60 })),
  ),
});
const Receipt = Schema.Struct({
  reminderId: RequestId,
  commandRevision: Revision,
  dispatchState: Schema.Literals(["open", "cancelled"]),
  reminderDate: Instant,
});
const Tools = Schema.Struct({ tools: Schema.Array(Schema.Struct({ name: Schema.String })) });
const ToolListResponse = Schema.Struct({
  jsonrpc: Schema.Literal("2.0"),
  id: Schema.String,
  result: Tools,
});

const Create = Schema.Struct({
  operation: Schema.Literal("create_music_reminder"),
  input: Schema.Struct({
    requestId: RequestId,
    musicTitle: Schema.String,
    artistName: Schema.String,
    musicUrl: Schema.String,
    albumCoverUrl: Schema.NullOr(Schema.String),
    reminderDate: Schema.String,
    notes: Schema.NullOr(Schema.String),
  }),
});
const Reschedule = Schema.Struct({
  operation: Schema.Literal("reschedule_music_reminder"),
  input: Schema.Struct({
    requestId: RequestId,
    reminderId: RequestId,
    expectedRevision: Schema.Int,
    reminderDate: Schema.String,
  }),
});
const Cancel = Schema.Struct({
  operation: Schema.Literal("cancel_music_reminder"),
  input: Schema.Struct({ requestId: RequestId, reminderId: RequestId, expectedRevision: Revision }),
});
export const Command = Schema.Union([Create, Reschedule, Cancel]);
export type Command = typeof Command.Type;
export type ListInput = {
  readonly view: "upcoming" | "sent" | "cancelled";
  readonly limit: number;
  readonly cursor?: string;
};

function mapToolError(result: typeof ToolResult.Type, dateInput: boolean): ReminderFailure {
  const text = result.content?.find((item) => item.type === "text")?.text;
  const error =
    Option.getOrUndefined(Schema.decodeUnknownOption(ToolError)(result.structuredContent)) ??
    Option.getOrUndefined(Schema.decodeUnknownOption(ToolError)(parseJson(text ?? null)));
  if (!error) {
    return unavailable;
  }
  const reason = error.message.split(":", 1)[0];
  switch (error.code) {
    case "verify_email":
      return { kind: "verify_email" };
    case "notifications_disabled":
      return { kind: "notifications_disabled" };
    case "recipient_suppressed":
      return { kind: "notifications_disabled" };
    case "access_denied":
    case "precondition_required":
      if (reason === "verify_email") {
        return { kind: "verify_email" };
      }
      if (reason === "notifications_disabled" || reason === "recipient_suppressed") {
        return { kind: "notifications_disabled" };
      }
      return permissionRequired;
    case "not_found":
      return notFound;
    case "conflict":
      return reason === "delivery_may_have_started"
        ? { kind: "delivery_started" }
        : { kind: "stale_revision" };
    case "expired":
      return { kind: "expired_request" };
    case "invalid_time":
      return { kind: "invalid_time" };
    case "invalid_input":
      return dateInput ? { kind: "invalid_time" } : { kind: "invalid_target" };
    case "rate_limited":
      return { kind: "rate_limited", retryAfterSeconds: error.retryAfterSeconds ?? 30 };
    default:
      return unavailable;
  }
}

function messages(text: string, type: string | null) {
  if (type?.split(";")[0]?.trim() === "application/json") {
    return [parseJson(text)];
  }
  if (type?.split(";")[0]?.trim() !== "text/event-stream") {
    return [];
  }
  return text
    .replaceAll("\r\n", "\n")
    .split("\n\n")
    .map((event) =>
      parseJson(
        event
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).replace(/^ /, ""))
          .join("\n"),
      ),
    );
}

type Call =
  | { readonly method: "tools/list" }
  | {
      readonly method: "tools/call";
      readonly name: Command["operation"] | "list_listening_reminders";
      readonly input: Command["input"] | ListInput;
    };

export function gbfmClient(
  config: ListenerConfig,
  runtime: Runtime,
  token: string,
  caller: AbortSignal,
  onUnauthorized: () => Promise<void>,
) {
  async function request<A>(
    call: Call,
    schema: Schema.Decoder<{ readonly jsonrpc: "2.0"; readonly id: string; readonly result: A }>,
  ): Promise<Result<A>> {
    const id = crypto.randomUUID();
    const requestHeaders = new Headers({
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "MCP-Protocol-Version": protocolVersion,
      "Mcp-Method": call.method,
    });
    const metadata = {
      "io.modelcontextprotocol/protocolVersion": protocolVersion,
      "io.modelcontextprotocol/clientCapabilities": {},
    };
    if (call.method === "tools/call") {
      requestHeaders.set("Mcp-Name", call.name);
    }
    const params =
      call.method === "tools/call"
        ? { name: call.name, arguments: call.input, _meta: metadata }
        : { _meta: metadata };
    try {
      const response = await runtime.fetch(config.resource, {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.any([caller, AbortSignal.timeout(networkDeadline)]),
        headers: requestHeaders,
        body: JSON.stringify({ jsonrpc: "2.0", id, method: call.method, params }),
      });
      if (!response.ok) {
        void response.body?.cancel().catch(() => undefined);
        if (response.status === 401) {
          await onUnauthorized();
          const postCallDenial = response.headers
            .get("WWW-Authenticate")
            ?.includes('error="invalid_token"');
          return {
            failure:
              call.method === "tools/call" &&
              call.name !== "list_listening_reminders" &&
              postCallDenial
                ? unavailable
                : connectRequired,
          };
        }
        if (response.status === 403) {
          return { failure: permissionRequired };
        }
        if (response.status === 429) {
          const seconds = Number(response.headers.get("Retry-After") ?? 30);
          return {
            failure: {
              kind: "rate_limited",
              retryAfterSeconds: Number.isFinite(seconds)
                ? Math.min(60, Math.max(1, Math.ceil(seconds)))
                : 30,
            },
          };
        }
        return { failure: unavailable };
      }
      const text = await boundedText(response, 256 * 1024);
      if (text === null) {
        return { failure: unavailable };
      }
      for (const message of messages(text, response.headers.get("content-type"))) {
        const decoded = Schema.decodeUnknownOption(schema)(message);
        if (decoded._tag === "Some" && decoded.value.id === id) {
          return { value: decoded.value.result };
        }
      }
      return { failure: unavailable };
    } catch {
      return { failure: unavailable };
    }
  }

  return {
    async command(command: Command) {
      const response = await request(
        { method: "tools/call", name: command.operation, input: command.input },
        Envelope,
      );
      if ("failure" in response) {
        return response;
      }
      if (response.value.isError) {
        return {
          failure: mapToolError(response.value, command.operation !== "cancel_music_reminder"),
        };
      }
      const result = parse(Receipt, response.value.structuredContent);
      const expectedRevision =
        "expectedRevision" in command.input ? command.input.expectedRevision : 0;
      const dispatchState = command.operation === "cancel_music_reminder" ? "cancelled" : "open";
      if (
        !result ||
        result.commandRevision !== expectedRevision + 1 ||
        result.dispatchState !== dispatchState ||
        ("reminderId" in command.input && command.input.reminderId !== result.reminderId) ||
        ("reminderDate" in command.input &&
          Date.parse(command.input.reminderDate) !== Date.parse(result.reminderDate))
      ) {
        return { failure: unavailable };
      }
      return { value: { requestId: command.input.requestId, reminderId: result.reminderId } };
    },
    async list(input: ListInput): Promise<Result<ListeningReminderPage>> {
      const response = await request(
        { method: "tools/call", name: "list_listening_reminders", input },
        Envelope,
      );
      if ("failure" in response) {
        return response;
      }
      if (response.value.isError) {
        return { failure: mapToolError(response.value, false) };
      }
      const page = parse(ListeningReminderPage, response.value.structuredContent);
      if (!page || page.reminders.length > input.limit) {
        return { failure: unavailable };
      }
      return { value: page };
    },
    async authorizeReceipt(operation: Command["operation"]): Promise<Result<true>> {
      const response = await request({ method: "tools/list" }, ToolListResponse);
      if ("failure" in response) {
        return response;
      }
      return response.value.tools.some((tool) => tool.name === operation)
        ? { value: true }
        : { failure: permissionRequired };
    },
  };
}
