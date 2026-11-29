import { Effect, Schema } from "effect";

class HostingCheckFailed extends Schema.TaggedError<HostingCheckFailed>()("HostingCheckFailed", {
  path: Schema.String,
  reason: Schema.String,
}) {}

const paths = [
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

const verify = Effect.gen(function*() {
  const origin = yield* Effect.try({
    try: () => new URL(Bun.argv[2] ?? "https://research.guidefari.com"),
    catch: () => new HostingCheckFailed({ path: "/", reason: "Invalid origin" }),
  });
  const documents = yield* Effect.forEach(paths, (path) => Effect.gen(function*() {
    const response = yield* Effect.tryPromise({
      try: () => fetch(new URL(path, origin), { redirect: "manual" }),
      catch: () => new HostingCheckFailed({ path, reason: "Request failed" }),
    });
    if (response.status !== 200 || !response.headers.get("content-type")?.includes("text/html")) {
      return yield* new HostingCheckFailed({ path, reason: `Expected HTML without a redirect, received HTTP ${response.status}` });
    }
    const html = yield* Effect.tryPromise({
      try: () => response.text(),
      catch: () => new HostingCheckFailed({ path, reason: "Could not read document" }),
    });
    const script = html.match(/<script[^>]+src="([^"]+)"/)?.[1];
    if (!script) return yield* new HostingCheckFailed({ path, reason: "Missing app entry" });
    return { path, script };
  }), { concurrency: 4 });
  const entry = documents[0]?.script;
  yield* Effect.forEach(documents, ({ path, script }) =>
    script === entry
      ? Effect.void
      : Effect.fail(new HostingCheckFailed({ path, reason: "Route is not served by the shared Research bundle" })));
  yield* Effect.log(`Verified ${documents.length} Research and GPU routes without redirects.`);
});

await Effect.runPromise(verify);
