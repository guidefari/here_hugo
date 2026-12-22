import { Effect, Schema } from "effect";
import { HttpClientRequest, HttpClientResponse, HttpIncomingMessage } from "effect/http";
import { LibraryArtistPage } from "../shared/library-artist";
import type { ArtistTarget } from "../shared/library-artist";

export const ArtistResult = Schema.Union([
  Schema.Struct({ status: Schema.Literals(["syncing", "unavailable", "failed", "changed"]) }),
  Schema.Struct({ status: Schema.Literal("ready"), page: LibraryArtistPage }),
]);
export const ArtistStatus = Schema.Literals([
  "loading",
  "ready",
  "syncing",
  "unavailable",
  "failed",
]);

export class ArtistTransportFailed extends Schema.TaggedError<ArtistTransportFailed>()(
  "ArtistTransportFailed",
  {},
) {}
export class ArtistStatusFailed extends Schema.TaggedError<ArtistStatusFailed>()(
  "ArtistStatusFailed",
  { status: Schema.Int },
) {}
export class ArtistPageMismatch extends Schema.TaggedError<ArtistPageMismatch>()(
  "ArtistPageMismatch",
  {},
) {}

export const readArtist = Effect.fn("Library.readArtist")(function* (
  target: typeof ArtistTarget.Type,
  offset: number,
  send: typeof window.fetch = fetch,
  revision?: string,
) {
  const params = new URLSearchParams({
    service: target.service,
    id: target.id,
    offset: String(offset),
  });
  if (revision !== undefined) {
    params.set("revision", revision);
  }
  const url = `/api/listening/library/artist?${params}`;
  const signal = yield* Effect.abortSignal;
  const response = yield* Effect.tryPromise({
    try: () =>
      send(url, {
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      }),
    catch: () => new ArtistTransportFailed(),
  });
  return yield* HttpClientResponse.matchStatus(
    HttpClientResponse.fromWeb(HttpClientRequest.get(url), response),
    {
      200: (response) =>
        Effect.gen(function* () {
          const page = yield* HttpIncomingMessage.schemaBodyJson(LibraryArtistPage)(response);
          if (
            page.id !== target.id ||
            page.service !== target.service ||
            page.offset !== offset ||
            page.url !== `https://open.spotify.com/artist/${target.id}` ||
            (revision !== undefined && page.revision !== revision) ||
            (page.nextOffset !== null && page.nextOffset !== offset + 20)
          ) {
            return yield* new ArtistPageMismatch();
          }
          return ArtistResult.make({ status: "ready", page });
        }),
      400: () => Effect.succeed(ArtistResult.make({ status: "unavailable" })),
      404: () => Effect.succeed(ArtistResult.make({ status: "unavailable" })),
      409: () => Effect.succeed(ArtistResult.make({ status: "changed" })),
      503: () => Effect.succeed(ArtistResult.make({ status: "syncing" })),
      orElse: (response) => Effect.fail(new ArtistStatusFailed({ status: response.status })),
    },
  );
}, Effect.scoped);
