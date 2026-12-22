import type { D1Database } from "@cloudflare/workers-types";
import { qualifiesForScrobble } from "@planetaryescape/opensound";
import { Effect, Schema } from "effect";
import type { JWTVerifyGetKey } from "jose";
import { BandcampPlay } from "../../../packages/spotify-api/bandcamp";
import { saveBandcampPlay } from "../../../packages/spotify-api/bandcamp-d1";
import { accessKeys, BandcampAccess, requireOwner } from "./bandcamp-access";

export interface BandcampEnv {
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

const readPlay = Effect.fn("Bandcamp.readPlay")(function* (request: Request, now: number) {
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
  const play = yield* decodePlay(body).pipe(
    Effect.mapError(() => new PlayRejected({ reason: "invalid" })),
  );
  if (play.startedAt + play.listenedMs > now + clockSkewMs) {
    return yield* new PlayRejected({ reason: "future" });
  }
  return play;
});

const recordPlay = Effect.fn("Bandcamp.recordPlay")(function* (
  request: Request,
  binding: D1Database,
  now: number,
) {
  const play = yield* readPlay(request, now);
  if (qualifiesForScrobble(play.durationMs, play.listenedMs) !== true) {
    return yield* new PlayRejected({ reason: "too-short" });
  }
  yield* saveBandcampPlay(binding, play, now);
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
    if (pathname !== "/api/bandcamp/plays") {
      return reply({ status: "not-found" }, 404);
    }
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { ...headers, Allow: "POST" } });
    }
    if (!env.HISTORY) {
      return yield* new BandcampUnconfigured();
    }
    yield* recordPlay(request, env.HISTORY, now);
    return reply({ status: "counted" });
  }).pipe(
    Effect.catchTags({
      AccessDenied: () => Effect.succeed(reply({ status: "denied" }, 401)),
      AccessUnavailable: () => Effect.succeed(reply({ status: "unavailable" }, 503)),
      BandcampUnconfigured: () => Effect.succeed(reply({ status: "unavailable" }, 503)),
      BandcampStorageError: () => Effect.succeed(reply({ status: "unavailable" }, 503)),
      PlayRejected: ({ reason }) => Effect.succeed(reply({ status: "rejected", reason }, 422)),
    }),
    Effect.runPromise,
  );
}
