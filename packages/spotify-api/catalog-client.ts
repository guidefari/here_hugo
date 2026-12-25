import { Context, Effect, Layer, Schema, Semaphore } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import type { Store } from "./token-store";

const scopeOf = (url: URL) => {
  if (url.origin === "https://musicbrainz.org" && url.pathname.startsWith("/ws/2/")) {
    return "musicbrainz";
  }
  if (url.origin === "https://query.wikidata.org" && url.pathname === "/sparql") {
    return "wikidata:sparql";
  }
  return null;
};
const Deadline = Schema.Int.check(
  Schema.isGreaterThanOrEqualTo(0),
  Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER),
);
const CatalogLimit = Schema.Struct({
  until: Deadline,
  next: Deadline,
  failures: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0), Schema.isLessThanOrEqualTo(16)),
});
export type CatalogLimit = typeof CatalogLimit.Type;
const keyOf = (scope: string) => `catalog:limits:v1:${scope}`;

export class CatalogUnavailable extends Schema.TaggedError<CatalogUnavailable>()(
  "CatalogUnavailable",
  {
    scope: Schema.String,
    reason: Schema.Literals([
      "cooldown",
      "status",
      "transport",
      "decode",
      "storage",
      "unsupported",
    ]),
    status: Schema.NullOr(Schema.Int),
    until: Schema.NullOr(Deadline),
  },
) {}

export class MetadataCatalog extends Context.Service<
  MetadataCatalog,
  {
    readonly get: (url: string) => Effect.Effect<unknown, CatalogUnavailable>;
    readonly limit: (url: string) => Effect.Effect<CatalogLimit, CatalogUnavailable>;
  }
>()("MetadataCatalog") {}

const permit = Semaphore.makeUnsafe(1);
const agent = "GuidefariListeningRoom/0.2.0 (https://music.guidefari.com)";
const minimum = 30 * 60_000;
const advised = 60_000;
const maximum = 6 * 60 * 60_000;
const scope = Effect.fn("Catalog.scope")((raw: string) => {
  return Effect.try({
    try: () => {
      const url = new URL(raw);
      const value = scopeOf(url);
      if (!value || url.username || url.password) {
        throw new Error("Unsupported catalog");
      }
      return value;
    },
    catch: () =>
      new CatalogUnavailable({
        scope: "unknown",
        reason: "unsupported",
        status: null,
        until: null,
      }),
  });
});

export function metadataCatalogLayer(
  store: Store,
  send: typeof fetch = fetch,
  clock: () => number = Date.now,
) {
  const write = Effect.fn("Catalog.saveLimit")((scope: string, state: CatalogLimit) => {
    return Effect.tryPromise({
      try: () => store.put(keyOf(scope), JSON.stringify(state)),
      catch: () => new CatalogUnavailable({ scope, reason: "storage", status: null, until: null }),
    });
  });
  return Layer.effect(
    MetadataCatalog,
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient;
      const read = Effect.fn("Catalog.limit")(function* (scope: string) {
        const raw = yield* Effect.tryPromise({
          try: () => store.get(keyOf(scope)),
          catch: () =>
            new CatalogUnavailable({ scope, reason: "storage", status: null, until: null }),
        });
        if (raw === null) {
          return { until: 0, next: 0, failures: 0 };
        }
        return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(CatalogLimit))(raw).pipe(
          Effect.mapError(
            () => new CatalogUnavailable({ scope, reason: "storage", status: null, until: null }),
          ),
        );
      });
      return MetadataCatalog.of({
        limit: Effect.fn("Catalog.status")(function* (url) {
          return yield* read(yield* scope(url));
        }),
        get: Effect.fn("Catalog.get")(function* (url) {
          const name = yield* scope(url);
          return yield* Effect.gen(function* () {
            const state = yield* read(name);
            const now = clock();
            if (state.until > now) {
              return yield* Effect.fail(
                new CatalogUnavailable({
                  scope: name,
                  reason: "cooldown",
                  status: null,
                  until: state.until,
                }),
              );
            }
            yield* Effect.sleep(Math.max(0, state.next - now));
            yield* write(name, { ...state, next: clock() + 1100 });
            let retryAfter: string | undefined;
            const response = client
              .execute(
                HttpClientRequest.get(url).pipe(
                  HttpClientRequest.setHeader("User-Agent", agent),
                  HttpClientRequest.setHeader("Accept", "application/json"),
                ),
              )
              .pipe(
                Effect.mapError(
                  () =>
                    new CatalogUnavailable({
                      scope: name,
                      reason: "transport",
                      status: null,
                      until: null,
                    }),
                ),
                Effect.flatMap(
                  HttpClientResponse.matchStatus({
                    200: (response) =>
                      response.json.pipe(
                        Effect.mapError(
                          () =>
                            new CatalogUnavailable({
                              scope: name,
                              reason: "decode",
                              status: 200,
                              until: null,
                            }),
                        ),
                      ),
                    orElse: (response) => {
                      retryAfter = response.headers["retry-after"];
                      return Effect.fail(
                        new CatalogUnavailable({
                          scope: name,
                          reason: "status",
                          status: response.status,
                          until: null,
                        }),
                      );
                    },
                  }),
                ),
                Effect.timeout("8 seconds"),
                Effect.catchTag("TimeoutError", () =>
                  Effect.fail(
                    new CatalogUnavailable({
                      scope: name,
                      reason: "transport",
                      status: null,
                      until: null,
                    }),
                  ),
                ),
              );
            const body = yield* response.pipe(
              Effect.catchTag("CatalogUnavailable", (failure) =>
                Effect.gen(function* () {
                  const failures = Math.min(16, state.failures + 1);
                  const current = clock();
                  const raw = retryAfter?.trim() ?? "";
                  const deadline = /^\d+$/.test(raw)
                    ? current + Number(raw) * 1000
                    : Date.parse(raw);
                  const told = Number.isSafeInteger(deadline);
                  const floor = told ? advised : minimum;
                  const backoff = Math.min(maximum, floor * 2 ** Math.min(failures - 1, 9));
                  const until = Math.max(current + backoff, told ? deadline : 0);
                  yield* write(name, { until, failures, next: current + 1100 });
                  return yield* Effect.fail(
                    new CatalogUnavailable({
                      scope: name,
                      reason: failure.reason,
                      status: failure.status,
                      until,
                    }),
                  );
                }),
              ),
            );
            yield* write(name, { until: 0, failures: 0, next: clock() + 1100 });
            return body;
          }).pipe(permit.withPermits(1));
        }),
      });
    }),
  ).pipe(
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(Layer.succeed(FetchHttpClient.Fetch, send)),
    Layer.provide(Layer.succeed(FetchHttpClient.RequestInit, { redirect: "manual" })),
  );
}
