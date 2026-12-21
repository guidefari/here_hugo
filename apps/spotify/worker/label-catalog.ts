import { Effect, Redacted, Schema } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import type { Store } from "./poll";
import { SpotifyId } from "./recording-archive";
import { spotifyBackgroundFetch } from "../../../packages/spotify-api/cooldown";
import {
  CatalogUnavailable,
  MetadataCatalog,
  metadataCatalogLayer,
} from "../../../packages/spotify-api/catalog-client";

const text = Schema.optionalKey(Schema.NullOr(Schema.String));
export const spotifyAlbums = Schema.decodeUnknownSync(
  Schema.Struct({
    albums: Schema.Array(
      Schema.NullOr(
        Schema.Struct({
          id: SpotifyId,
          label: text,
          external_ids: Schema.optionalKey(Schema.Struct({ upc: text })),
          images: Schema.optionalKey(Schema.Array(Schema.Struct({ url: Schema.String }))),
        }),
      ),
    ),
  }),
);
const appleId = Schema.String.check(Schema.isPattern(/^[1-9]\d*$/));
const appleAlbum = Schema.Struct({
  id: appleId,
  type: Schema.Literal("albums"),
  attributes: Schema.Struct({ recordLabel: text, upc: text }),
});
export const appleAlbums = Schema.decodeUnknownSync(
  Schema.Struct({ data: Schema.Array(appleAlbum) }),
);
export const appleSongs = Schema.decodeUnknownSync(
  Schema.Struct({
    data: Schema.Array(
      Schema.Struct({
        id: appleId,
        type: Schema.Literal("songs"),
        relationships: Schema.Struct({ albums: Schema.Struct({ data: Schema.Array(appleAlbum) }) }),
      }),
    ),
  }),
);
const releases = Schema.decodeUnknownSync(
  Schema.Struct({
    count: Schema.Int,
    releases: Schema.Array(
      Schema.Struct({
        barcode: text,
        "label-info": Schema.optionalKey(
          Schema.Array(
            Schema.Struct({
              label: Schema.optionalKey(Schema.NullOr(Schema.Struct({ name: Schema.String }))),
            }),
          ),
        ),
      }),
    ),
  }),
);
export function musicBrainzLabel(raw: unknown, barcode: string) {
  const data = releases(raw);
  const item = data.releases[0];
  if (data.count !== 1 || data.releases.length !== 1 || item?.barcode !== barcode) {
    return null;
  }
  const labels = new Set(item["label-info"]?.map((row) => row.label?.name.trim()));
  const [name] = labels;
  return labels.size === 1 && name && name !== "[no label]" ? name : null;
}
const apple = Schema.fromJsonString(Schema.Struct({ developer: Schema.NonEmptyString }));
const spotify = Schema.fromJsonString(Schema.Struct({ access: Schema.NonEmptyString }));
const requestFor = Effect.fn("Labels.request")(function* (store: Store, url: string) {
  const read = (key: string) => Effect.tryPromise(() => store.get(key));
  const request = HttpClientRequest.get(url);
  switch (new URL(url).origin) {
    case "https://api.music.apple.com": {
      const auth = yield* Schema.decodeUnknownEffect(apple)(yield* read("apple:grant"));
      return HttpClientRequest.bearerToken(request, Redacted.make(auth.developer));
    }
    case "https://api.spotify.com": {
      const auth = yield* Schema.decodeUnknownEffect(spotify)(yield* read("grant"));
      return HttpClientRequest.bearerToken(request, Redacted.make(auth.access));
    }
    default:
      return yield* Effect.fail(
        new CatalogUnavailable({
          scope: "unknown",
          reason: "unsupported",
          status: null,
          until: null,
        }),
      );
  }
});
export class CatalogStatus extends Schema.TaggedError<CatalogStatus>()("CatalogStatus", {
  status: Schema.Int,
  retry: Schema.UndefinedOr(Schema.String),
}) {}
export const catalogRequest = Effect.fn("Labels.catalog")(function* (
  store: Store,
  url: string,
  send: typeof fetch,
) {
  const origin = new URL(url).origin;
  if (origin === "https://musicbrainz.org" || origin === "https://query.wikidata.org") {
    return yield* MetadataCatalog.use((client) => client.get(url)).pipe(
      Effect.provide(metadataCatalogLayer(store, send)),
    );
  }
  return yield* requestFor(store, url).pipe(
    Effect.flatMap((request) => HttpClient.HttpClient.use((client) => client.execute(request))),
    Effect.flatMap(
      HttpClientResponse.matchStatus({
        200: (response) => response.json,
        orElse: (response) =>
          Effect.fail(
            new CatalogStatus({
              status: response.status,
              retry: response.headers["retry-after"],
            }),
          ),
      }),
    ),
    Effect.provide(FetchHttpClient.layer),
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
    Effect.provideService(FetchHttpClient.Fetch, spotifyBackgroundFetch(store, send)),
    Effect.scoped,
    Effect.timeout("8 seconds"),
  );
});
export function catalog(store: Store, url: string, send: typeof fetch) {
  return Effect.runPromise(catalogRequest(store, url, send));
}
