import { Effect, Schedule, Schema } from "effect";
import type { Duration } from "effect";

export class HostingCheckFailed extends Schema.TaggedError<HostingCheckFailed>()(
  "HostingCheckFailed",
  {
    path: Schema.String,
    reason: Schema.String,
  },
) {}

export const researchPaths = [
  "/",
  "/reports/sops/",
  "/foundations/networking/",
  "/moodboard/",
  "/wheels/",
  "/gpu/",
  "/gpu/scenes/random-dots",
  "/gpu/scenes/noise-beams",
  "/gpu/scenes/image-mosaic",
  "/gpu/scenes/mosaic-mirror",
];

interface VerificationOptions {
  readonly retries?: number;
  readonly retryDelay?: Duration.Input;
  readonly requestTimeoutMs?: number;
}

export const verifyResearchHosting = Effect.fnUntraced(function* (
  origin: URL,
  options: VerificationOptions = {},
) {
  const check = Effect.gen(function* () {
    const documents = yield* Effect.forEach(
      researchPaths,
      (path) =>
        Effect.gen(function* () {
          const response = yield* Effect.tryPromise({
            try: (signal) =>
              fetch(new URL(path, origin), {
                redirect: "manual",
                signal: AbortSignal.any([
                  signal,
                  AbortSignal.timeout(options.requestTimeoutMs ?? 5000),
                ]),
              }),
            catch: () => new HostingCheckFailed({ path, reason: "Request failed or timed out" }),
          });
          if (
            response.status !== 200 ||
            !response.headers.get("content-type")?.includes("text/html")
          ) {
            return yield* new HostingCheckFailed({
              path,
              reason: `Expected HTML without a redirect, received HTTP ${response.status} (${response.headers.get("content-type") ?? "no content type"})`,
            });
          }
          const html = yield* Effect.tryPromise({
            try: () => response.text(),
            catch: () =>
              new HostingCheckFailed({ path, reason: "Could not read document before timeout" }),
          });
          const script = html.match(/<script[^>]+src="([^"]+)"/)?.[1];
          if (!script) {
            return yield* new HostingCheckFailed({ path, reason: "Missing app entry" });
          }
          return { path, script };
        }),
      { concurrency: 4 },
    );
    const entry = documents[0]?.script;
    yield* Effect.forEach(documents, ({ path, script }) =>
      script === entry
        ? Effect.void
        : Effect.fail(
            new HostingCheckFailed({
              path,
              reason: `Expected shared Research bundle ${entry}, received ${script}`,
            }),
          ),
    );
  });
  yield* check.pipe(
    Effect.tapError(({ path, reason }) =>
      Effect.logWarning("Research hosting verification has not converged", { path, reason }),
    ),
    Effect.retry({
      times: options.retries ?? 3,
      schedule: Schedule.spaced(options.retryDelay ?? "5 seconds"),
    }),
  );
  yield* Effect.log(`Verified ${researchPaths.length} Research and GPU routes without redirects.`);
});
