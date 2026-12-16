import { sentryDsn } from "./dsn";

type Job = "spotify.poll" | "spotify.feed" | "spotify.sync" | "spotify.connect";
type Stage =
  | "grant"
  | "refresh"
  | "playback"
  | "snapshot"
  | "history"
  | "authorization"
  | "rate_limit";
const dsn = new URL(sentryDsn);
const endpoint = `${dsn.origin}/api${dsn.pathname}/envelope/?sentry_key=${dsn.username}&sentry_version=7`;
const id = () => crypto.randomUUID().replaceAll("-", "");

type Delivery = (url: string, options: RequestInit) => Promise<Response>;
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
      op: `spotify.${stage}`,
      description: stage,
      start_timestamp: since / 1000,
      timestamp: end / 1000,
    });
    since = end;
    stage = next;
  }
  async function post<T>(type: "event" | "transaction" | "check_in", data: T) {
    const event_id = id();
    const body =
      [{ event_id, dsn: sentryDsn }, { type }, { ...data, event_id }]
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
  async function finish(ok: boolean) {
    mark(stage);
    const environment = job === "spotify.sync" ? "local" : "production";
    const status = ok ? "ok" : "internal_error";
    const common = {
      environment,
      platform: "javascript",
      timestamp: since / 1000,
      tags: { application: "spotify", operation: job, stage },
      contexts: { trace: { trace_id, span_id, op: job, status } },
    };
    const deliveries: Array<Promise<void>> = [];
    if (!ok) {
      deliveries.push(
        post("event", {
          ...common,
          level: "error",
          message: `${job} failed at ${stage}`,
          fingerprint: [job, stage],
        }),
      );
    }
    if (!ok || job === "spotify.sync" || Math.random() < 0.1) {
      deliveries.push(
        post("transaction", {
          ...common,
          type: "transaction",
          transaction: job,
          start_timestamp: started / 1000,
          spans,
        }),
      );
    }
    if (job === "spotify.poll") {
      deliveries.push(
        post("check_in", {
          check_in_id: id(),
          monitor_slug: "guidefari-spotify-playback",
          status: ok ? "ok" : "error",
          environment,
          duration: (since - started) / 1000,
          monitor_config: {
            schedule: { type: "crontab", value: "* * * * *" },
            checkin_margin: 2,
            max_runtime: 1,
            timezone: "UTC",
          },
        }),
      );
    }
    const results = await Promise.allSettled(deliveries);
    return results.every((result) => result.status === "fulfilled");
  }
  return { mark, finish };
}
