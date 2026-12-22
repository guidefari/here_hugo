import { Clock, Context, Effect, Layer, Redacted, Schema, Semaphore } from "effect";
import { Base64Url } from "effect/encoding";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import {
  bandcampClientId,
  BandcampGrant,
  bandcampResource,
} from "../../../packages/spotify-api/bandcamp";
import type { BandcampGrantRequest } from "../../../packages/spotify-api/bandcamp";
import { connectUrl, issuer } from "./settings";
import { LiveStore, SavedStore } from "./state";

export class SignInNeeded extends Schema.TaggedError<SignInNeeded>()("SignInNeeded", {}) {}
export class SignInFailed extends Schema.TaggedError<SignInFailed>()("SignInFailed", {
  step: Schema.Literals(["authorize", "token"]),
}) {}
export class AccessOffline extends Schema.TaggedError<AccessOffline>()("AccessOffline", {}) {}

export class SignInWindow extends Context.Service<
  SignInWindow,
  {
    readonly callback: string;
    readonly open: (url: string) => Effect.Effect<string, SignInFailed>;
  }
>()("bandcamp/SignInWindow") {}

const NotAccepted = Schema.Struct({
  error: Schema.Literals(["invalid_grant", "invalid_client"]),
});

const random = Effect.sync(() => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Base64Url.encode(bytes);
});

const challengeOf = (verifier: string) =>
  Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))).pipe(
    Effect.map((digest) => Base64Url.encode(new Uint8Array(digest))),
  );

// Cloudflare Access can refuse a PKCE challenge that starts with "-" or "_".
const proofKey = Effect.gen(function* () {
  const verifier = yield* random;
  return { verifier, challenge: yield* challengeOf(verifier) };
}).pipe(Effect.repeat({ until: ({ challenge }) => /^[A-Za-z0-9]/.test(challenge) }));

const refreshEarlyMs = 30_000;

const make = Effect.gen(function* () {
  const http = yield* HttpClient.HttpClient;
  const saved = yield* SavedStore;
  const live = yield* LiveStore;
  const signIn = yield* SignInWindow;
  const refreshing = yield* Semaphore.make(1);

  const authorize = Effect.fn("Access.authorize")(function* () {
    const { verifier, challenge } = yield* proofKey;
    const state = yield* random;
    const url = new URL(`${issuer}/cdn-cgi/access/oauth/authorization`);
    url.search = new URLSearchParams({
      client_id: bandcampClientId,
      redirect_uri: signIn.callback,
      response_type: "code",
      resource: bandcampResource,
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    }).toString();
    const returned = URL.parse(yield* signIn.open(url.href));
    const code = returned?.searchParams.get("code");
    if (
      !returned ||
      !code ||
      `${returned.origin}${returned.pathname}` !== signIn.callback ||
      returned.searchParams.get("state") !== state ||
      (returned.searchParams.get("iss") ?? issuer) !== issuer
    ) {
      return yield* new SignInFailed({ step: "authorize" });
    }
    return { code, verifier };
  });

  const requestGrant = Effect.fn("Access.requestGrant")((grant: BandcampGrantRequest) =>
    HttpClientRequest.post(connectUrl).pipe(
      HttpClientRequest.bodyJsonUnsafe(grant),
      http.execute,
      Effect.mapError(() => new AccessOffline()),
      Effect.flatMap(
        HttpClientResponse.matchStatus({
          "2xx": (response) =>
            HttpClientResponse.schemaBodyJson(BandcampGrant)(response).pipe(
              Effect.mapError(() => new SignInFailed({ step: "token" })),
            ),
          "5xx": () => Effect.fail(new AccessOffline()),
          429: () => Effect.fail(new AccessOffline()),
          orElse: (response) =>
            HttpClientResponse.schemaBodyJson(NotAccepted)(response).pipe(
              Effect.mapError(() => new SignInFailed({ step: "token" })),
              Effect.flatMap(() => Effect.fail(new SignInNeeded())),
            ),
        }),
      ),
    ),
  );

  const keep = Effect.fn("Access.keepGrant")(function* (grant: BandcampGrant, previous?: string) {
    const refreshToken = grant.refresh_token ?? previous;
    if (!refreshToken) {
      return yield* new SignInFailed({ step: "token" });
    }
    yield* saved.update((state) => ({
      ...state,
      phase: "connected",
      credential: { refreshToken },
    }));
    const now = yield* Clock.currentTimeMillis;
    yield* live.update((state) => ({
      ...state,
      access: { token: grant.access_token, expiresAt: Math.round(now + grant.expires_in * 1000) },
    }));
    return Redacted.make(grant.access_token);
  });

  const connect = Effect.fn("Access.connect")(function* () {
    const { code, verifier } = yield* authorize();
    yield* keep(yield* requestGrant({ grant: "code", code, verifier }));
  });

  const signedOut = Effect.all([
    saved.update((state) => ({ ...state, phase: "signed-out", credential: null })),
    live.update((state) => ({ ...state, access: null })),
  ]);

  const token = Effect.fn("Access.token")(function* () {
    const { access } = yield* live.read;
    const now = yield* Clock.currentTimeMillis;
    if (access && access.expiresAt - refreshEarlyMs > now) {
      return Redacted.make(access.token);
    }
    const { credential } = yield* saved.read;
    if (!credential) {
      return yield* new SignInNeeded();
    }
    const grant = yield* requestGrant({
      grant: "refresh",
      refreshToken: credential.refreshToken,
    }).pipe(Effect.tapErrorTag("SignInNeeded", () => signedOut));
    return yield* keep(grant, credential.refreshToken);
  }, refreshing.withPermits(1));

  const forgetToken = live.update((state) => ({ ...state, access: null }));

  return { connect, token, forgetToken };
});

export class Access extends Context.Service<Access, Effect.Success<typeof make>>()(
  "bandcamp/Access",
) {
  static readonly layer = Layer.effect(Access, make);
}
