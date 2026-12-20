import { Effect, Layer } from "effect";
import { FetchHttpClient, HttpClient } from "effect/http";
import { spotifyBackgroundFetch } from "./cooldown";
import type { Store } from "./token-store";

export function spotifyBackgroundClient(store: Store, send: typeof fetch = fetch) {
  return Layer.effect(
    HttpClient.HttpClient,
    HttpClient.HttpClient.use((client) =>
      Effect.succeed(HttpClient.filterStatus(client, (status) => status !== 429)),
    ),
  ).pipe(
    Layer.provide(
      FetchHttpClient.layer.pipe(
        Layer.provide(Layer.succeed(FetchHttpClient.Fetch, spotifyBackgroundFetch(store, send))),
      ),
    ),
  );
}
