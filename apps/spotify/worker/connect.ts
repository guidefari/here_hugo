import { Schema } from "effect";
import { musicJob } from "@here/telemetry/music";
import type { Store } from "./poll";
import { exchangePlaybackCode } from "../../../packages/spotify-api/spotify";

const redirect = "https://spotify.guidefari.com/api/auth/spotify/callback";
const pending = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      clientId: Schema.NonEmptyString,
      verifier: Schema.NonEmptyString,
      expires: Schema.Number,
      scope: Schema.optionalKey(Schema.String),
      accountId: Schema.optionalKey(Schema.String),
    }),
  ),
);
const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'",
};

export async function connect(request: Request, store: Store) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code");
  if (
    request.method !== "GET" ||
    url.origin + url.pathname !== redirect ||
    !code ||
    !/^[a-f0-9]{64}$/.test(state)
  ) {
    return new Response(null, { status: 403, headers });
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(state));
  const key =
    "connect:" +
    Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
  const raw = await store.get(key);
  if (!raw) {
    return new Response("Authorization expired", { status: 403, headers });
  }
  const job = musicJob("spotify.connect", "authorization");
  let ok = false;
  try {
    const session = pending(raw);
    if (session.expires <= Date.now()) {
      return new Response("Authorization expired", { status: 403, headers });
    }
    const authorization =
      session.scope && session.accountId
        ? { scope: session.scope, accountId: session.accountId }
        : undefined;
    if ((session.scope !== undefined || session.accountId !== undefined) && !authorization) {
      return new Response("Invalid authorization request", { status: 403, headers });
    }
    await exchangePlaybackCode(
      store,
      session.clientId,
      redirect,
      code,
      session.verifier,
      authorization,
    );
    await store.delete?.(key);
    ok = true;
    return new Response(null, { status: 303, headers: { ...headers, Location: "/" } });
  } catch {
    return new Response("Spotify connection failed.", { status: 502, headers });
  } finally {
    await job.finish(ok);
  }
}
