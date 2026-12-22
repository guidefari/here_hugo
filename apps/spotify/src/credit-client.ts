import { Effect, Schema } from "effect";
import { HttpClientRequest, HttpClientResponse, HttpIncomingMessage } from "effect/http";
import { LibraryCreditPage } from "../shared/library-credit";
import type { CreditTarget } from "../shared/library-credit";

export const CreditResult = Schema.Union([
  Schema.Struct({ status: Schema.Literals(["syncing", "unavailable", "failed", "changed"]) }),
  Schema.Struct({ status: Schema.Literal("ready"), page: LibraryCreditPage }),
]);
export const CreditStatus = Schema.Literals([
  "loading",
  "ready",
  "syncing",
  "unavailable",
  "failed",
]);

export class CreditTransportFailed extends Schema.TaggedError<CreditTransportFailed>()(
  "CreditTransportFailed",
  {},
) {}
export class CreditStatusFailed extends Schema.TaggedError<CreditStatusFailed>()(
  "CreditStatusFailed",
  { status: Schema.Int },
) {}
export class CreditPageMismatch extends Schema.TaggedError<CreditPageMismatch>()(
  "CreditPageMismatch",
  {},
) {}

export const readCredit = Effect.fn("Library.readCredit")(function* (
  target: typeof CreditTarget.Type,
  offset: number,
  send: typeof window.fetch = fetch,
  revision?: string,
) {
  const params = new URLSearchParams({ artist: target.artist });
  if (target.album !== null) {
    params.set("album", target.album);
  }
  params.set("offset", String(offset));
  if (revision !== undefined) {
    params.set("revision", revision);
  }
  const url = `/api/listening/library/credit?${params}`;
  const signal = yield* Effect.abortSignal;
  const response = yield* Effect.tryPromise({
    try: () =>
      send(url, {
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      }),
    catch: () => new CreditTransportFailed(),
  });
  return yield* HttpClientResponse.matchStatus(
    HttpClientResponse.fromWeb(HttpClientRequest.get(url), response),
    {
      200: (response) =>
        Effect.gen(function* () {
          const page = yield* HttpIncomingMessage.schemaBodyJson(LibraryCreditPage)(response);
          if (
            page.artist !== target.artist ||
            page.album !== target.album ||
            page.offset !== offset ||
            (revision !== undefined && page.revision !== revision) ||
            (page.nextOffset !== null && page.nextOffset !== offset + 20)
          ) {
            return yield* new CreditPageMismatch();
          }
          return CreditResult.make({ status: "ready", page });
        }),
      400: () => Effect.succeed(CreditResult.make({ status: "unavailable" })),
      404: () => Effect.succeed(CreditResult.make({ status: "unavailable" })),
      409: () => Effect.succeed(CreditResult.make({ status: "changed" })),
      503: () => Effect.succeed(CreditResult.make({ status: "syncing" })),
      orElse: (response) => Effect.fail(new CreditStatusFailed({ status: response.status })),
    },
  );
}, Effect.scoped);
