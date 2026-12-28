import { sentryDsn } from "./dsn";
import type { SerializedMetric } from "@sentry/core";

type Job =
  | "spotify.poll"
  | "spotify.feed"
  | "spotify.sync"
  | "spotify.connect"
  | "spotify.history"
  | "spotify.likes"
  | "spotify.albums"
  | "spotify.playlists"
  | "spotify.health"
  | "apple.recent"
  | "apple.library"
  | "listening.evidence"
  | "listening.timeline"
  | "listening.recording"
  | "apple.renewal";
type Stage =
  | "request"
  | "grant"
  | "ownership"
  | "snapshot_read"
  | "provider"
  | "snapshot_write"
  | "refresh"
  | "playback"
  | "snapshot"
  | "membership"
  | "history"
  | "authorization"
  | "rate_limit";
const dsn = new URL(sentryDsn);
const endpoint = `${dsn.origin}/api${dsn.pathname}/envelope/?sentry_key=${dsn.username}&sentry_version=7`;
const id = () => crypto.randomUUID().replaceAll("-", "");

type Delivery = (url: string, options: RequestInit) => Promise<Response>;
const errorCategories = [
  "storage",
  "account-mismatch",
  "network",
  "http",
  "schema",
  "configuration",
  "rate-limit",
  "consent-required",
  "timeout",
  "unknown",
] as const;
type FailureTags = {
  error_category?: (typeof errorCategories)[number];
  http_status?: number;
};
export type MusicFailureDetails = {
  category: (typeof errorCategories)[number];
  httpStatus?: number;
};
type Segment = {
  trace_id: string;
  parent_span_id: string;
  span_id: string;
  op: string;
  description: Stage;
  start_timestamp: number;
  timestamp: number;
};
export function musicJob(job: Job, first: Stage, send: Delivery = fetch) {
  const namespace = job.slice(0, job.indexOf("."));
  const started = Date.now();
  const trace_id = id();
  const span_id = id().slice(0, 16);
  const spans: Array<Segment> = [];
  let stage = first;
  let since = started;
  function mark(next: Stage) {
    const end = Date.now();
    spans.push({
      trace_id,
      parent_span_id: span_id,
      span_id: id().slice(0, 16),
      op: `${namespace}.${stage}`,
      description: stage,
      start_timestamp: since / 1000,
      timestamp: end / 1000,
    });
    since = end;
    stage = next;
  }
  async function post<T>(type: "event" | "transaction" | "trace_metric", data: T) {
    const event_id = id();
    const item =
      type === "trace_metric"
        ? { type, item_count: 2, content_type: "application/vnd.sentry.items.trace-metric+json" }
        : { type };
    const body =
      [{ event_id, dsn: sentryDsn }, item, type === "trace_metric" ? data : { ...data, event_id }]
        .map((row) => JSON.stringify(row))
        .join("\n") + "\n";
    const response = await send(endpoint, {
      method: "POST",
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) {
      throw new Error("Sentry delivery failed");
    }
  }
  async function finish(
    ok: boolean,
    reason?: "consent-required" | "provider" | "storage" | "account-mismatch" | "timeout",
    details?: MusicFailureDetails,
  ) {
    mark(stage);
    const environment = job === "spotify.sync" ? "local" : "production";
    const status = ok ? "ok" : "internal_error";
    // Project only reviewed scalar fields, including at runtime for untyped callers.
    const category = errorCategories.find((value) => value === details?.category);
    const httpStatus = details?.httpStatus;
    const diagnostics: FailureTags = {};
    if (category !== undefined) {
      diagnostics.error_category = category;
    }
    if (
      typeof httpStatus === "number" &&
      Number.isInteger(httpStatus) &&
      httpStatus >= 100 &&
      httpStatus <= 599
    ) {
      diagnostics.http_status = httpStatus;
    }
    const common = {
      environment,
      platform: "javascript",
      timestamp: since / 1000,
      tags: { application: "spotify", operation: job, stage, reason, ...diagnostics },
      contexts: { trace: { trace_id, span_id, op: job, status } },
    };
    const transaction = () =>
      post("transaction", {
        ...common,
        type: "transaction",
        transaction: job,
        start_timestamp: started / 1000,
        spans,
      });
    const deliveriesFor = {
      ok: () => (job === "spotify.sync" || Math.random() < 0.1 ? [transaction()] : []),
      internal_error: () => [
        post("event", {
          ...common,
          level: "error",
          message: `${job} failed at ${stage}`,
          fingerprint: [job, stage],
        }),
        transaction(),
      ],
    };
    const deliveries = deliveriesFor[status]();
    const metric: Pick<SerializedMetric, "timestamp" | "trace_id" | "span_id" | "attributes"> = {
      timestamp: since / 1000,
      trace_id,
      span_id,
      attributes: {
        application: { type: "string", value: "spotify" },
        "sentry.environment": { type: "string", value: environment },
        operation: { type: "string", value: job },
        outcome: { type: "string", value: ok ? "ok" : "error" },
        stage: { type: "string", value: stage },
      },
    };
    const items: Array<SerializedMetric> = [
      { ...metric, name: "spotify.operations", type: "counter", value: 1 },
      {
        ...metric,
        name: "spotify.duration",
        type: "distribution",
        unit: "millisecond",
        value: Math.max(0, since - started),
      },
    ];
    deliveries.push(post("trace_metric", { version: 2, items }));
    const results = await Promise.allSettled(deliveries);
    return results.every((result) => result.status === "fulfilled");
  }
  return { mark, finish };
}
