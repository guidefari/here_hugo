import { Effect, Schema } from "effect";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { JWTVerifyGetKey } from "jose";

export const BandcampAccess = Schema.Struct({
  issuer: Schema.String.check(Schema.isPattern(/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/)),
  audience: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)),
});
export type BandcampAccess = typeof BandcampAccess.Type;

export class AccessDenied extends Schema.TaggedError<AccessDenied>()("AccessDenied", {}) {}
export class AccessUnavailable extends Schema.TaggedError<AccessUnavailable>()(
  "AccessUnavailable",
  {},
) {}

const isInvalidToken = Schema.is(
  Schema.Struct({
    code: Schema.String.check(Schema.isPattern(/^ERR_J(?!OSE_GENERIC$|WKS_TIMEOUT$)/)),
  }),
);

const keySets = new Map<string, JWTVerifyGetKey>();
export function accessKeys(issuer: string) {
  const known = keySets.get(issuer);
  if (known) {
    return known;
  }
  const keys = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
  keySets.set(issuer, keys);
  return keys;
}

export const requireOwner = Effect.fn("BandcampAccess.requireOwner")(function* (
  request: Request,
  access: BandcampAccess,
  keys: JWTVerifyGetKey,
) {
  const assertion = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!assertion) {
    return yield* new AccessDenied();
  }
  const { payload } = yield* Effect.tryPromise({
    try: () =>
      jwtVerify(assertion, keys, {
        issuer: access.issuer,
        audience: access.audience,
        algorithms: ["RS256"],
        requiredClaims: ["exp", "iat", "sub", "email"],
      }),
    catch: (cause) => (isInvalidToken(cause) ? new AccessDenied() : new AccessUnavailable()),
  });
  if (!payload.sub || !payload["email"]) {
    return yield* new AccessDenied();
  }
});
