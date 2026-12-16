import { Schema } from "effect";
import type { musicJob } from "@here/telemetry/music";
import { nowPlaying } from "../../../packages/spotify-api/spotify";

export interface Store {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl: number }): Promise<void>;
}

const grant = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      clientId: Schema.NonEmptyString,
      refresh: Schema.NonEmptyString,
      access: Schema.NonEmptyString,
      expires: Schema.Number,
    }),
  ),
);
const tokens = Schema.decodeUnknownSync(
  Schema.Struct({
    access_token: Schema.NonEmptyString,
    refresh_token: Schema.optionalKey(Schema.NonEmptyString),
    expires_in: Schema.Number,
    scope: Schema.optionalKey(Schema.Literal("user-read-playback-state")),
  }),
);

type Job = ReturnType<typeof musicJob>;
async function access(store: Store, raw: string, job?: Job) {
  const current = grant(raw);
  if (current.expires > Date.now() + 120_000) {
    return current.access;
  }
  job?.mark("refresh");
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: current.refresh,
      client_id: current.clientId,
    }),
  });
  if (!response.ok) {
    if (response.status === 429) {
      job?.mark("rate_limit");
    }
    throw new Error("Spotify refresh failed");
  }
  const result = tokens(await response.json());
  await store.put(
    "grant",
    JSON.stringify({
      clientId: current.clientId,
      refresh: result.refresh_token ?? current.refresh,
      access: result.access_token,
      expires: Date.now() + result.expires_in * 1000,
    }),
  );
  return result.access_token;
}

export async function poll(store: Store, read = nowPlaying, job?: Job) {
  const raw = await store.get("grant");
  if (!raw) {
    throw new Error("Spotify grant missing");
  }
  const observed = Date.now();
  const token = await access(store, raw, job);
  job?.mark("playback");
  const current = await read(token).catch(() => null);
  if (current) {
    job?.mark("snapshot");
  }
  const visible =
    current?.state === "playing" && current.track
      ? { state: "playing", track: current.track, service: "Spotify" }
      : { state: "idle", track: null };
  await store.put("playback", JSON.stringify({ ...visible, observed }), { expirationTtl: 90 });
  if (!current) {
    throw new Error("Spotify playback unavailable");
  }
}
