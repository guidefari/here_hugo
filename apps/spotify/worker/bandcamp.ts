import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Schema } from "effect";
import type { JWTVerifyGetKey } from "jose";
import { BandcampNowPlaying, BandcampPlay } from "../../../packages/spotify-api/bandcamp";
import { saveBandcampPlay } from "../../../packages/spotify-api/bandcamp-d1";
import type { Store } from "../../../packages/spotify-api/token-store";
import { saveBandcampPlaying } from "./bandcamp-playing";
import { rememberPlayedAlbum } from "./bandcamp-albums";
import { rememberPlayedLabel } from "./bandcamp-played-labels";
import { accessKeys, BandcampAccess, requireOwner } from "./bandcamp-access";
import { playThresholdMs } from "../../../packages/spotify-api/listening";

export interface BandcampEnv {
  readonly CURRENT?: Store;
  readonly HISTORY?: D1Database;
  readonly BANDCAMP_ACCESS_ISSUER?: string;
  readonly BANDCAMP_ACCESS_AUDIENCE?: string;
}

class PlayRejected extends Schema.TaggedError<PlayRejected>()("PlayRejected", {
  reason: Schema.Literals(["invalid", "too-large", "future", "too-short"]),
}) {}
class BandcampUnconfigured extends Schema.TaggedError<BandcampUnconfigured>()(
  "BandcampUnconfigured",
  {},
) {}

const clockSkewMs = 60_000;
const bodyLimit = 8192;
const decodeAccess = Schema.decodeUnknownEffect(BandcampAccess);
const decodePlay = Schema.decodeUnknownEffect(Schema.fromJsonString(BandcampPlay), {
  onExcessProperty: "error",
});

const decodePlaying = Schema.decodeUnknownEffect(Schema.fromJsonString(BandcampNowPlaying), {
  onExcessProperty: "error",
});

const readBody = Effect.fn("Bandcamp.readBody")(function* (request: Request) {
  if (Number(request.headers.get("Content-Length")) > bodyLimit) {
    return yield* new PlayRejected({ reason: "too-large" });
  }
  const body = yield* Effect.tryPromise({
    try: () => request.text(),
    catch: () => new PlayRejected({ reason: "invalid" }),
  });
  if (body.length > bodyLimit) {
    return yield* new PlayRejected({ reason: "too-large" });
  }
  return body;
});

const readPlay = Effect.fn("Bandcamp.readPlay")(function* (request: Request, now: number) {
  const play = yield* decodePlay(yield* readBody(request)).pipe(
    Effect.mapError(() => new PlayRejected({ reason: "invalid" })),
  );
  if (play.startedAt + play.listenedMs > now + clockSkewMs) {
    return yield* new PlayRejected({ reason: "future" });
  }
  return play;
});

const recordPlaying = Effect.fn("Bandcamp.recordPlaying")(function* (
  request: Request,
  store: Store,
  now: number,
) {
  const playing = yield* decodePlaying(yield* readBody(request)).pipe(
    Effect.mapError(() => new PlayRejected({ reason: "invalid" })),
  );
  if (playing.state === "playing" && playing.since > now + clockSkewMs) {
    return yield* new PlayRejected({ reason: "future" });
  }
  yield* saveBandcampPlaying(store, playing, now);
});

const recordPlay = Effect.fn("Bandcamp.recordPlay")(function* (
  request: Request,
  binding: D1Database,
  store: Store | undefined,
  now: number,
) {
  const play = yield* readPlay(request, now);
  if (play.durationMs <= playThresholdMs || play.listenedMs < playThresholdMs) {
    return yield* new PlayRejected({ reason: "too-short" });
  }
  yield* saveBandcampPlay(binding, play, now);
  if (store) {
    yield* rememberPlayedLabel(store, play, now).pipe(
      Effect.catchTag("PlayedLabelsError", () =>
        Effect.logWarning("Bandcamp play label could not be saved"),
      ),
    );
    yield* rememberPlayedAlbum(store, play).pipe(
      Effect.catchTag("PlayedAlbumsError", () =>
        Effect.logWarning("Bandcamp album link could not be saved"),
      ),
    );
  }
});

export function bandcamp(request: Request, env: BandcampEnv, now: number, keys?: JWTVerifyGetKey) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  const { pathname } = new URL(request.url);
  const reply = (body: { readonly status: string; readonly reason?: string }, status = 200) =>
    Response.json(body, { status, headers });
  return Effect.gen(function* () {
    const access = yield* decodeAccess({
      issuer: env.BANDCAMP_ACCESS_ISSUER,
      audience: env.BANDCAMP_ACCESS_AUDIENCE,
    }).pipe(Effect.mapError(() => new BandcampUnconfigured()));
    yield* requireOwner(request, access, keys ?? accessKeys(access.issuer));
    if (pathname === "/api/bandcamp" && /^(?:GET|POST)$/.test(request.method)) {
      return reply({ status: "ready" });
    }
    if (pathname !== "/api/bandcamp/plays" && pathname !== "/api/bandcamp/now-playing") {
      return reply({ status: "not-found" }, 404);
    }
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { ...headers, Allow: "POST" } });
    }
    if (pathname === "/api/bandcamp/now-playing") {
      if (!env.CURRENT) {
        return yield* new BandcampUnconfigured();
      }
      yield* recordPlaying(request, env.CURRENT, now);
      return reply({ status: "shown" });
    }
    if (!env.HISTORY) {
      return yield* new BandcampUnconfigured();
    }
    yield* recordPlay(request, env.HISTORY, env.CURRENT, now);
    return reply({ status: "counted" });
  }).pipe(
    Effect.catchTags({
      AccessDenied: () => Effect.succeed(reply({ status: "denied" }, 401)),
      AccessUnavailable: () => Effect.succeed(reply({ status: "unavailable" }, 503)),
      BandcampUnconfigured: () => Effect.succeed(reply({ status: "unavailable" }, 503)),
      BandcampStorageError: () => Effect.succeed(reply({ status: "unavailable" }, 503)),
      PlaybackStoreError: () => Effect.succeed(reply({ status: "unavailable" }, 503)),
      PlayRejected: ({ reason }) => Effect.succeed(reply({ status: "rejected", reason }, 422)),
    }),
    Effect.runPromise,
  );
}
