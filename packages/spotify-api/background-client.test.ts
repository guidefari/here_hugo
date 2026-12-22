import { Effect, Schema } from "effect";
import { makeSpotifyLayer, SpotifyRequest } from "@planetaryescape/opensound";
import { expect, it } from "vitest";
import { spotifyBackgroundClient } from "./background-client";
import { cooldownKeys } from "./cooldown";

it("persists an SDK rate limit and blocks a second SDK client without another request", async () => {
  const data = new Map<string, string>();
  const store = {
    get: async (k: string) => data.get(k) ?? null,
    put: async (k: string, v: string) => {
      data.set(k, v);
    },
  };
  let calls = 0;
  const send = Object.assign(
    async () => {
      calls++;
      return Response.json(
        { error: { status: 429, message: "Too many requests" } },
        { status: 429, headers: { "retry-after": "51151" } },
      );
    },
    { preconnect: fetch.preconnect },
  );
  const read = () =>
    Effect.gen(function* () {
      const client = yield* SpotifyRequest;
      return yield* client.getJsonWithSchema("/me/tracks", Schema.Unknown);
    }).pipe(
      Effect.as("ok"),
      Effect.catchTag("SpotifyHttpError", (error) =>
        error.status === 429 ? Effect.succeed("limited") : Effect.fail(error),
      ),
      Effect.provide(
        makeSpotifyLayer(
          {
            clientId: "fixture",
            httpClientLayer: spotifyBackgroundClient(store, send),
            retry: { maxRetries: 0 },
          },
          { accessToken: "fixture" },
        ),
      ),
      Effect.timeout("2 seconds"),
      Effect.runPromise,
    );
  const first = await read();
  expect(first).toBe("limited");
  expect(data.has(cooldownKeys.likes)).toBe(true);
  const next = await read();
  expect(next).toBe("limited");
  expect(calls).toBe(1);
});
