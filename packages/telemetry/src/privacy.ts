import type { BrowserOptions, ErrorEvent, StackFrame } from "@sentry/browser";
import type { Integration, MetricEnvelope } from "@sentry/core";
import { playgroundAttributes } from "./playground-contract";
import { boardAttributes } from "./board-contract";

export type Application = "blog" | "research" | "gpu";
type BrowserSpan = Parameters<NonNullable<BrowserOptions["beforeSendSpan"]>>[0];

const errorTypes = new Set([
  "Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError",
  "URIError", "EvalError", "AggregateError",
]);
const operations = new Set(["pageload", "navigation", "ui.render", "resource.script", "resource.css"]);

export function routeName(application: Application, path: string) {
  const base = "https://here-hugo.invalid";
  let pathname: string;
  try {
    pathname = new URL(path, base).pathname;
  } catch {
    pathname = "/";
  }
  if (pathname === "/") return "/";
  if (application === "blog" && /^\/play\/?$/.test(pathname)) return "/play";
  if (application === "research" && pathname.startsWith("/reports/")) return "/reports/:report";
  if (application === "research" && /^\/e46\/?$/.test(pathname)) return "/e46";
  if (application === "gpu" && pathname.startsWith("/scenes/")) return "/scenes/:scene";
  return "/:page";
}

export function scrubError(event: ErrorEvent, application: Application): ErrorEvent {
  const trace = event.contexts?.trace;
  return {
    type: undefined,
    ...(event.event_id ? { event_id: event.event_id } : {}),
    ...(event.timestamp ? { timestamp: event.timestamp } : {}),
    level: event.level ?? "error",
    platform: "javascript",
    ...(event.release ? { release: event.release } : {}),
    environment: "production",
    tags: { application },
    ...(trace?.trace_id && trace.span_id ? {
      contexts: { trace: { trace_id: trace.trace_id, span_id: trace.span_id } },
    } : {}),
    exception: {
      values: (event.exception?.values ?? []).map((exception) => ({
        type: exception.type && errorTypes.has(exception.type) ? exception.type : "Error",
        value: "Application error; inspect the sanitized stack.",
        mechanism: { type: "generic", handled: exception.mechanism?.handled ?? false },
        stacktrace: { frames: (exception.stacktrace?.frames ?? []).map(scrubFrame) },
      })),
    },
  };
}

function scrubFrame(frame: StackFrame): StackFrame {
  return {
    filename: (frame.filename ?? "unknown").split(/[?#]/)[0] ?? "unknown",
    function: frame.function ?? "anonymous",
    lineno: frame.lineno ?? 0,
    colno: frame.colno ?? 0,
    in_app: frame.in_app ?? false,
  };
}

export function scrubSpan(span: BrowserSpan, application: Application, release?: string): BrowserSpan {
  const operation = span.attributes["sentry.op"];
  const playground = operation === "playground" ? playgroundAttributes(span.attributes) : {};
  const playgroundOperation = playground["playground.operation"];
  const board = operation === "board" && application === "research" ? boardAttributes(span.attributes) : {};
  const boardOperation = board["board.operation"];
  let safeOperation = "ui.render";
  if (typeof operation === "string" && operations.has(operation)) safeOperation = operation;
  if (playgroundOperation) safeOperation = "playground";
  if (boardOperation) safeOperation = "board";
  let name = span.is_segment ? routeName(application, span.name) : safeOperation;
  if (playgroundOperation) name = `playground.${playgroundOperation}`;
  if (boardOperation) name = `board.${boardOperation}`;
  return {
    trace_id: span.trace_id,
    ...(span.parent_span_id ? { parent_span_id: span.parent_span_id } : {}),
    span_id: span.span_id,
    name,
    start_timestamp: span.start_timestamp,
    ...(span.end_timestamp !== undefined ? { end_timestamp: span.end_timestamp } : {}),
    status: span.status,
    is_segment: span.is_segment,
    attributes: {
      "sentry.op": safeOperation,
      "sentry.origin": playgroundOperation || boardOperation ? "manual" : "auto",
      "sentry.environment": "production",
      "sentry.segment.name.source": "route",
      ...(release ? { "sentry.release": `here-hugo@${release}` } : {}),
      application,
      ...playground,
      ...board,
    },
  };
}

export function scrubMetric(
  metric: Parameters<NonNullable<BrowserOptions["beforeSendMetric"]>>[0],
): ReturnType<NonNullable<BrowserOptions["beforeSendMetric"]>> {
  const names = new Set([
    "playground.operations", "playground.duration", "playground.search.matches",
    "playground.workspace.files", "playground.actions",
    "board.operations", "board.duration", "board.images", "board.pixels", "board.frame_gap",
  ]);
  if (!names.has(metric.name) || !Number.isFinite(metric.value) || metric.value < 0) return null;
  return {
    name: metric.name,
    type: metric.type,
    value: metric.value,
    ...(metric.name.endsWith(".duration") || metric.name === "board.frame_gap" ? { unit: "millisecond" } : {}),
    attributes: metric.name.startsWith("board.") ? boardAttributes(metric.attributes ?? {}) : playgroundAttributes(metric.attributes ?? {}),
  };
}

export function metricPrivacyIntegration(application: Application = "blog", release?: string): Integration {
  return {
    name: "MetricPrivacy",
    setup(client) {
      client.on("beforeEnvelope", (envelope) => {
        const items = envelope[1].filter((item): item is MetricEnvelope[1][number] => item[0].type === "trace_metric");
        for (const [, container] of items) {
          for (const metric of container.items) {
            const attributes = metric.attributes ?? {};
            const sanitize = metric.name.startsWith("board.") ? boardAttributes : playgroundAttributes;
            const safe = sanitize(Object.fromEntries(
              Object.entries(attributes).map(([key, attribute]) => [key, attribute.value]),
            ));
            metric.attributes = {
              ...Object.fromEntries(Object.entries(attributes).filter(
                ([key, attribute]) => safe[key] !== undefined && safe[key] === attribute.value,
              )),
              application: { type: "string", value: application },
              "sentry.environment": { type: "string", value: "production" },
              ...(release ? { "sentry.release": { type: "string", value: `here-hugo@${release}` } } : {}),
            };
          }
        }
      });
    },
  };
}
