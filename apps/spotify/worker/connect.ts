import { Schema } from "effect";
import { musicJob } from "@here/telemetry/music";
import type { Store } from "./poll";
import { exchangePlaybackCode, nowPlaying } from "../../../packages/spotify-api/spotify";

const redirect = "https://spotify.guidefari.com/api/auth/spotify/callback";
const pending = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      clientId: Schema.NonEmptyString,
      verifier: Schema.NonEmptyString,
      expires: Schema.Number,
    }),
  ),
);
const credentials = Schema.decodeUnknownSync(
  Schema.Struct({
    access_token: Schema.NonEmptyString,
    refresh_token: Schema.NonEmptyString,
    expires_in: Schema.Number,
    scope: Schema.Literal("user-read-playback-state"),
  }),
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
    const tokens = credentials(
      await exchangePlaybackCode(session.clientId, redirect, code, session.verifier),
    );
    job.mark("playback");
    await nowPlaying(tokens.access_token);
    job.mark("grant");
    await store.put(
      "grant",
      JSON.stringify({
        clientId: session.clientId,
        refresh: tokens.refresh_token,
        access: tokens.access_token,
        expires: Date.now() + tokens.expires_in * 1000,
      }),
    );
    ok = true;
    return new Response(null, { status: 303, headers: { ...headers, Location: "/" } });
  } catch {
    return new Response("Spotify connection failed.", { status: 502, headers });
  } finally {
    await job.finish(ok);
  }
}
