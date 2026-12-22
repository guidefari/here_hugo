import { Effect, Schema } from "effect";
import { HttpClientRequest, HttpClientResponse, HttpIncomingMessage } from "effect/http";
import { LibraryAlbumPage } from "../shared/library-album";
import type { AlbumTarget } from "../shared/library-album";

export const AlbumResult = Schema.Union([
  Schema.Struct({ status: Schema.Literals(["syncing", "unavailable", "failed", "changed"]) }),
  Schema.Struct({ status: Schema.Literal("ready"), page: LibraryAlbumPage }),
]);
export const AlbumStatus = Schema.Literals([
  "loading",
  "ready",
  "syncing",
  "unavailable",
  "failed",
]);

export class AlbumTransportFailed extends Schema.TaggedError<AlbumTransportFailed>()(
  "AlbumTransportFailed",
  {},
) {}
export class AlbumStatusFailed extends Schema.TaggedError<AlbumStatusFailed>()(
  "AlbumStatusFailed",
  { status: Schema.Int },
) {}
export class AlbumPageMismatch extends Schema.TaggedError<AlbumPageMismatch>()(
  "AlbumPageMismatch",
  {},
) {}

export const readAlbum = Effect.fn("Library.readAlbum")(function* (
  target: typeof AlbumTarget.Type,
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
  const url = `/api/listening/library/album?${params}`;
  const signal = yield* Effect.abortSignal;
  const response = yield* Effect.tryPromise({
    try: () =>
      send(url, {
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      }),
    catch: () => new AlbumTransportFailed(),
  });
  return yield* HttpClientResponse.matchStatus(
    HttpClientResponse.fromWeb(HttpClientRequest.get(url), response),
    {
      200: (response) =>
        Effect.gen(function* () {
          const page = yield* HttpIncomingMessage.schemaBodyJson(LibraryAlbumPage)(response);
          if (
            page.id !== target.id ||
            page.service !== target.service ||
            page.offset !== offset ||
            page.url !== `https://open.spotify.com/album/${target.id}` ||
            (revision !== undefined && page.revision !== revision) ||
            (page.nextOffset !== null && page.nextOffset !== offset + 20)
          ) {
            return yield* new AlbumPageMismatch();
          }
          return AlbumResult.make({ status: "ready", page });
        }),
      400: () => Effect.succeed(AlbumResult.make({ status: "unavailable" })),
      404: () => Effect.succeed(AlbumResult.make({ status: "unavailable" })),
      409: () => Effect.succeed(AlbumResult.make({ status: "changed" })),
      503: () => Effect.succeed(AlbumResult.make({ status: "syncing" })),
      orElse: (response) => Effect.fail(new AlbumStatusFailed({ status: response.status })),
    },
  );
}, Effect.scoped);
