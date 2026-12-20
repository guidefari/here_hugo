import { Effect, Redacted, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { listenerLayer } from "@planetaryescape/opensound/apple-effect";

export const grant = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      developer: Schema.NonEmptyString,
      user: Schema.NonEmptyString,
      expiry: Schema.Int,
    }),
  ),
);

export const listener = (auth: { readonly developer: string; readonly user: string }) =>
  listenerLayer({
    token: Effect.succeed(Redacted.make(auth.developer)),
    userToken: Effect.succeed(Redacted.make(auth.user)),
  });

export function appleFetch(
  send: (url: string, init: RequestInit) => Promise<Response>,
  signal?: AbortSignal,
) {
  const request = (input: RequestInfo | URL, init?: RequestInit) => {
    const signals = [AbortSignal.timeout(10_000)];
    if (signal) {
      signals.push(signal);
    }
    if (init?.signal) {
      signals.push(init.signal);
    }
    return send(typeof input === "object" && "url" in input ? input.url : String(input), {
      ...init,
      redirect: "manual",
      signal: AbortSignal.any(signals),
    });
  };
  return Effect.provideService(
    FetchHttpClient.Fetch,
    Object.assign(request, { preconnect: fetch.preconnect }),
  );
}
