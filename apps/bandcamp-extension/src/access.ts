import { Clock, Context, Effect, Layer, Redacted, Schema, Semaphore } from "effect";
import { Base64Url } from "effect/encoding";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import { resource } from "./settings";
import { LiveStore, SavedStore } from "./state";

export class SignInNeeded extends Schema.TaggedError<SignInNeeded>()("SignInNeeded", {}) {}
export class SignInFailed extends Schema.TaggedError<SignInFailed>()("SignInFailed", {
  step: Schema.Literals(["discover", "register", "authorize", "token"]),
}) {}
export class AccessOffline extends Schema.TaggedError<AccessOffline>()("AccessOffline", {}) {}

export class SignInWindow extends Context.Service<
  SignInWindow,
  {
    readonly callback: string;
    readonly open: (url: string) => Effect.Effect<string, SignInFailed>;
  }
>()("bandcamp/SignInWindow") {}

const Opaque = Schema.String.check(
  Schema.isMaxLength(8192),
  Schema.isPattern(/^[\u0021-\u007e]+$/),
);
const Protected = Schema.Struct({
  resource: Schema.Literal(resource),
  authorization_servers: Schema.Tuple([Schema.String]),
});
const Server = Schema.Struct({
  issuer: Schema.String,
  authorization_endpoint: Schema.String,
  token_endpoint: Schema.String,
  registration_endpoint: Schema.String,
});
type Server = typeof Server.Type;
const Client = Schema.Struct({ client_id: Opaque });
const Grant = Schema.Struct({
  access_token: Opaque,
  refresh_token: Schema.optionalKey(Opaque),
  expires_in: Schema.Finite.check(Schema.isGreaterThan(0)),
});
type Grant = typeof Grant.Type;
const InvalidGrant = Schema.Struct({ error: Schema.Literal("invalid_grant") });

const isTrustedIssuer = (issuer: string) => {
  const url = URL.parse(issuer);
  return (
    url?.origin === issuer &&
    (url.origin === new URL(resource).origin ||
      (url.protocol === "https:" && url.hostname.endsWith(".cloudflareaccess.com")))
  );
};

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

  const read = <A, I>(address: string, schema: Schema.Codec<A, I>) =>
    http.get(address).pipe(
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
      Effect.mapError(() => new SignInFailed({ step: "discover" })),
    );

  const discover = Effect.fn("Access.discover")(function* () {
    const url = new URL(resource);
    const guarded = yield* read(
      `${url.origin}/.well-known/cloudflare-access-protected-resource${url.pathname}`,
      Protected,
    );
    const [issuer] = guarded.authorization_servers;
    if (!isTrustedIssuer(issuer)) {
      return yield* new SignInFailed({ step: "discover" });
    }
    const server = yield* read(`${issuer}/.well-known/oauth-authorization-server`, Server);
    const endpoints = [
      server.authorization_endpoint,
      server.token_endpoint,
      server.registration_endpoint,
    ];
    if (server.issuer !== issuer || endpoints.some((end) => URL.parse(end)?.origin !== issuer)) {
      return yield* new SignInFailed({ step: "discover" });
    }
    return server;
  });

  const register = Effect.fn("Access.register")((server: Server) =>
    HttpClientRequest.post(server.registration_endpoint).pipe(
      HttpClientRequest.bodyJsonUnsafe({
        client_name: "Listening room for Bandcamp",
        resource,
        redirect_uris: [signIn.callback],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      }),
      http.execute,
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.flatMap(HttpClientResponse.schemaBodyJson(Client)),
      Effect.map((client) => client.client_id),
      Effect.mapError(() => new SignInFailed({ step: "register" })),
    ),
  );

  const authorize = Effect.fn("Access.authorize")(function* (server: Server, clientId: string) {
    const { verifier, challenge } = yield* proofKey;
    const state = yield* random;
    const url = new URL(server.authorization_endpoint);
    url.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: signIn.callback,
      response_type: "code",
      resource,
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
      (returned.searchParams.get("iss") ?? server.issuer) !== server.issuer
    ) {
      return yield* new SignInFailed({ step: "authorize" });
    }
    return { code, verifier };
  });

  const requestGrant = Effect.fn("Access.requestGrant")(
    (server: Server, fields: Record<string, string>) =>
      HttpClientRequest.post(server.token_endpoint).pipe(
        HttpClientRequest.bodyUrlParams({ ...fields, resource }),
        http.execute,
        Effect.mapError(() => new AccessOffline()),
        Effect.flatMap(
          HttpClientResponse.matchStatus({
            "2xx": (response) =>
              HttpClientResponse.schemaBodyJson(Grant)(response).pipe(
                Effect.mapError(() => new SignInFailed({ step: "token" })),
              ),
            "5xx": () => Effect.fail(new AccessOffline()),
            429: () => Effect.fail(new AccessOffline()),
            orElse: (response) =>
              HttpClientResponse.schemaBodyJson(InvalidGrant)(response).pipe(
                Effect.mapError(() => new SignInFailed({ step: "token" })),
                Effect.flatMap(() => Effect.fail(new SignInNeeded())),
              ),
          }),
        ),
      ),
  );

  const keep = Effect.fn("Access.keepGrant")(function* (
    grant: Grant,
    clientId: string,
    previous?: string,
  ) {
    const refreshToken = grant.refresh_token ?? previous;
    if (!refreshToken) {
      return yield* new SignInFailed({ step: "token" });
    }
    yield* saved.update((state) => ({
      ...state,
      phase: "connected",
      credential: { clientId, refreshToken },
    }));
    const now = yield* Clock.currentTimeMillis;
    yield* live.update((state) => ({
      ...state,
      access: { token: grant.access_token, expiresAt: Math.round(now + grant.expires_in * 1000) },
    }));
    return Redacted.make(grant.access_token);
  });

  const connect = Effect.fn("Access.connect")(function* () {
    const server = yield* discover();
    const clientId = yield* register(server);
    const { code, verifier } = yield* authorize(server, clientId);
    const grant = yield* requestGrant(server, {
      client_id: clientId,
      grant_type: "authorization_code",
      code,
      redirect_uri: signIn.callback,
      code_verifier: verifier,
    });
    yield* keep(grant, clientId);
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
    const server = yield* discover().pipe(Effect.mapError(() => new AccessOffline()));
    const grant = yield* requestGrant(server, {
      client_id: credential.clientId,
      grant_type: "refresh_token",
      refresh_token: credential.refreshToken,
    }).pipe(Effect.tapErrorTag("SignInNeeded", () => signedOut));
    return yield* keep(grant, credential.clientId, credential.refreshToken);
  }, refreshing.withPermits(1));

  const forgetToken = live.update((state) => ({ ...state, access: null }));

  return { connect, token, forgetToken };
});

export class Access extends Context.Service<Access, Effect.Success<typeof make>>()(
  "bandcamp/Access",
) {
  static readonly layer = Layer.effect(Access, make);
}
