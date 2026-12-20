import { Effect, Option, Redacted, Schema } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import type { Store } from "./poll";
import type { Edition } from "./recording-directory";
import { SpotifyId } from "./recording-archive";

const credit = Schema.NullOr(Schema.NonEmptyString);
const cached = Schema.decodeUnknownOption(Schema.fromJsonString(credit));
const spotifyGrant = Schema.fromJsonString(Schema.Struct({ access: Schema.NonEmptyString }));
const appleGrant = Schema.fromJsonString(Schema.Struct({ developer: Schema.NonEmptyString }));
const track = Schema.Struct({ id: SpotifyId, album: Schema.Struct({ id: SpotifyId }) });
const album = Schema.Struct({ id: SpotifyId, label: Schema.optionalKey(credit) });
const appleSong = Schema.Struct({
  data: Schema.Tuple([
    Schema.Struct({
      id: Schema.String,
      relationships: Schema.Struct({
        albums: Schema.Struct({
          data: Schema.Array(
            Schema.Struct({
              type: Schema.Literal("albums"),
              attributes: Schema.Struct({ recordLabel: Schema.optionalKey(credit) }),
            }),
          ),
        }),
      }),
    }),
  ]),
});

const get = (url: string, token: Redacted.Redacted<string>) =>
  HttpClient.HttpClient.use((client) =>
    client.execute(HttpClientRequest.get(url).pipe(HttpClientRequest.bearerToken(token))).pipe(
      Effect.flatMap(
        HttpClientResponse.matchStatus({
          200: (response) => response.json,
          orElse: ({ status }) => Effect.fail({ status }),
        }),
      ),
    ),
  );

const lookup = Effect.fn("Recording.label")(function* (store: Store, url: string) {
  const read = (key: string) => Effect.tryPromise(() => store.get(key));
  const song = url.match(/^https:\/\/music\.apple\.com\/([a-z]{2})\/song\/([1-9]\d*)$/);
  if (song) {
    const auth = yield* Schema.decodeUnknownEffect(appleGrant)(yield* read("apple:grant"));
    const response = yield* get(
      `https://api.music.apple.com/v1/catalog/${song[1]}/songs/${song[2]}?include=albums`,
      Redacted.make(auth.developer),
    );
    const {
      data: [item],
    } = yield* Schema.decodeUnknownEffect(appleSong)(response);
    const albums = item.relationships.albums.data;
    return item.id === song[2] && albums.length === 1
      ? albums[0]?.attributes.recordLabel?.trim() || null
      : null;
  }
  const id = url.match(/^https:\/\/open\.spotify\.com\/track\/([a-zA-Z0-9]{22})$/)?.[1];
  if (!id) {
    return null;
  }
  const auth = yield* Schema.decodeUnknownEffect(spotifyGrant)(yield* read("grant"));
  const token = Redacted.make(auth.access);
  const songData = yield* Schema.decodeUnknownEffect(track)(
    yield* get(`https://api.spotify.com/v1/tracks/${id}`, token),
  );
  if (songData.id !== id) {
    return null;
  }
  const albumData = yield* Schema.decodeUnknownEffect(album)(
    yield* get(`https://api.spotify.com/v1/albums/${songData.album.id}`, token),
  );
  return albumData.id === songData.album.id ? albumData.label?.trim() || null : null;
});

export const labelBudget = 4;
export function labels(store: Store, editions: ReadonlyArray<Edition>, send: typeof fetch = fetch) {
  return Effect.forEach(
    editions.slice(0, labelBudget),
    ({ url }) =>
      Effect.gen(function* () {
        const key = `record-label:v1:${url}`;
        const saved = cached(yield* Effect.tryPromise(() => store.get(key)));
        if (Option.isSome(saved)) {
          return saved.value;
        }
        const label = yield* lookup(store, url);
        yield* Effect.tryPromise(() =>
          store.put(key, JSON.stringify(label), { expirationTtl: label ? 604_800 : 3600 }),
        ).pipe(Effect.ignore);
        return label;
      }).pipe(
        Effect.timeout("2500 millis"),
        Effect.catch(() => Effect.succeed(null)),
      ),
    { concurrency: labelBudget },
  ).pipe(
    Effect.provide(FetchHttpClient.layer),
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
    Effect.provideService(FetchHttpClient.Fetch, send),
    Effect.scoped,
    Effect.runPromise,
  );
}
