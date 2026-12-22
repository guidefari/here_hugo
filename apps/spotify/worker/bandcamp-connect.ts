import { Effect, Schema } from "effect";
import {
  bandcampAccessIssuer,
  bandcampClientId,
  bandcampExtensionCallback,
  bandcampExtensionOrigin,
  BandcampGrantRequest,
  bandcampResource,
} from "../../../packages/spotify-api/bandcamp";

type Transport = (input: string, init: RequestInit) => Promise<Response>;

class GrantRejected extends Schema.TaggedError<GrantRejected>()("GrantRejected", {}) {}
class GrantUnavailable extends Schema.TaggedError<GrantUnavailable>()("GrantUnavailable", {}) {}

const bodyLimit = 16_384;
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const decodeGrant = Schema.decodeUnknownEffect(Schema.fromJsonString(BandcampGrantRequest), {
  onExcessProperty: "error",
});

const readGrant = Effect.fn("BandcampConnect.readGrant")(function* (request: Request) {
  if (Number(request.headers.get("Content-Length")) > bodyLimit) {
    return yield* new GrantRejected();
  }
  const body = yield* Effect.tryPromise({
    try: () => request.text(),
    catch: () => new GrantRejected(),
  });
  if (body.length > bodyLimit) {
    return yield* new GrantRejected();
  }
  return yield* decodeGrant(body).pipe(Effect.mapError(() => new GrantRejected()));
});

const fieldsFor = (grant: BandcampGrantRequest) =>
  grant.grant === "code"
    ? {
        grant_type: "authorization_code",
        code: grant.code,
        code_verifier: grant.verifier,
        redirect_uri: bandcampExtensionCallback,
      }
    : { grant_type: "refresh_token", refresh_token: grant.refreshToken };

// Access refuses token requests that carry a browser Origin, so the extension's go through here.
export function bandcampConnect(request: Request, transport: Transport) {
  if (request.method !== "POST") {
    return Promise.resolve(
      new Response(null, { status: 405, headers: { ...headers, Allow: "POST" } }),
    );
  }
  if (request.headers.get("Origin") !== bandcampExtensionOrigin) {
    return Promise.resolve(new Response(null, { status: 403, headers }));
  }
  return Effect.gen(function* () {
    const grant = yield* readGrant(request);
    const { status, body } = yield* Effect.tryPromise({
      try: async (signal) => {
        const response = await transport(`${bandcampAccessIssuer}/cdn-cgi/access/oauth/token`, {
          method: "POST",
          body: new URLSearchParams({
            ...fieldsFor(grant),
            client_id: bandcampClientId,
            resource: bandcampResource,
          }),
          redirect: "manual",
          signal,
        });
        return { status: response.status, body: await response.text() };
      },
      catch: () => new GrantUnavailable(),
    }).pipe(
      Effect.timeoutOrElse({
        duration: "10 seconds",
        orElse: () => Effect.fail(new GrantUnavailable()),
      }),
    );
    if (status >= 300 && status < 400) {
      return yield* new GrantUnavailable();
    }
    return new Response(body, {
      status,
      headers: { ...headers, "Content-Type": "application/json" },
    });
  }).pipe(
    Effect.catchTags({
      GrantRejected: () =>
        Effect.succeed(Response.json({ error: "invalid_request" }, { status: 400, headers })),
      GrantUnavailable: () =>
        Effect.succeed(
          Response.json({ error: "temporarily_unavailable" }, { status: 503, headers }),
        ),
    }),
    Effect.runPromise,
  );
}
