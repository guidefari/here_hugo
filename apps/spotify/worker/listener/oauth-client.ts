import { Option, Schema } from "effect";
import { hasExactScopes, networkDeadline, scopeString } from "./config";
import type { ListenerConfig, Runtime } from "./config";
import { boundedText, connectRequired, parseJson, permissionRequired, unavailable } from "./http";
import type { Result } from "./http";

const token = Schema.NonEmptyString.check(
  Schema.isMaxLength(8192),
  Schema.isPattern(/^[\u0021-\u007e]+$/),
);
const Tokens = Schema.Struct({
  access_token: token,
  refresh_token: token,
  token_type: Schema.NonEmptyString,
  scope: Schema.NonEmptyString,
  expires_in: Schema.Int.check(Schema.isGreaterThan(0)),
});
const Claims = Schema.Struct({
  active: Schema.Literal(true),
  iss: Schema.NonEmptyString,
  aud: Schema.optionalKey(Schema.Union([Schema.String, Schema.Array(Schema.String)])),
  client_id: Schema.NonEmptyString,
  sub: Schema.NonEmptyString,
  scope: Schema.NonEmptyString,
  exp: Schema.Int.check(Schema.isGreaterThan(0)),
});
const OAuthError = Schema.Struct({ error: Schema.String });

export const Grant = Schema.Struct({
  accessToken: token,
  refreshToken: token,
  subject: Schema.NonEmptyString,
  accessExpiresAt: Schema.Int,
  grantExpiresAt: Schema.Int,
});
export type Grant = typeof Grant.Type;

const formEncode = (value: string) => new URLSearchParams([["", value]]).toString().slice(1);

export function oauthClient(config: ListenerConfig, runtime: Runtime) {
  const basic = btoa(`${formEncode(config.clientId)}:${formEncode(config.clientSecret)}`);

  async function post(
    endpoint: "token" | "introspect",
    body: URLSearchParams,
    signal: AbortSignal,
  ) {
    const response = await runtime.fetch(`${config.issuer}/oauth2/${endpoint}`, {
      method: "POST",
      redirect: "manual",
      signal,
      headers: {
        Accept: "application/json",
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    if (response.status >= 300 && response.status < 400) {
      void response.body?.cancel().catch(() => undefined);
      return { ok: false, json: undefined };
    }
    return { ok: response.ok, json: parseJson(await boundedText(response, 32 * 1024)) };
  }

  async function exchange(
    parameters: Record<string, string>,
    caller: AbortSignal,
  ): Promise<Result<Grant>> {
    const signal = AbortSignal.any([caller, AbortSignal.timeout(networkDeadline)]);
    try {
      const result = await post(
        "token",
        new URLSearchParams({ ...parameters, resource: config.resource }),
        signal,
      );
      if (!result.ok) {
        const error = Schema.decodeUnknownOption(OAuthError)(result.json);
        if (error._tag === "Some" && error.value.error === "invalid_grant") {
          return { failure: connectRequired };
        }
        if (error._tag === "Some" && error.value.error === "invalid_scope") {
          return { failure: permissionRequired };
        }
        return { failure: unavailable };
      }
      const tokens = Schema.decodeUnknownOption(Tokens)(result.json);
      if (tokens._tag === "None" || tokens.value.token_type.toLowerCase() !== "bearer") {
        return { failure: unavailable };
      }
      if (!hasExactScopes(tokens.value.scope)) {
        return { failure: permissionRequired };
      }
      const tokenReceivedAt = runtime.now();
      const introspect = (token: string, type: string) =>
        post("introspect", new URLSearchParams({ token, token_type_hint: type }), signal);
      const [accessInfo, refreshInfo] = await Promise.all([
        introspect(tokens.value.access_token, "access_token"),
        introspect(tokens.value.refresh_token, "refresh_token"),
      ]);
      if (!accessInfo.ok || !refreshInfo.ok) {
        return { failure: unavailable };
      }
      const access = Option.getOrUndefined(Schema.decodeUnknownOption(Claims)(accessInfo.json));
      const refresh = Option.getOrUndefined(Schema.decodeUnknownOption(Claims)(refreshInfo.json));
      if (!access || !refresh) {
        return { failure: connectRequired };
      }
      const audience = typeof access.aud === "string" ? [access.aud] : access.aud;
      if (
        audience?.length !== 1 ||
        audience[0] !== config.resource ||
        access.client_id !== config.clientId ||
        refresh.client_id !== config.clientId ||
        access.iss !== config.issuer ||
        refresh.iss !== config.issuer ||
        access.sub !== refresh.sub ||
        !hasExactScopes(access.scope) ||
        !hasExactScopes(refresh.scope)
      ) {
        return { failure: permissionRequired };
      }

      const accessExpiresAt = Math.min(
        access.exp * 1000,
        tokenReceivedAt + tokens.value.expires_in * 1000,
      );
      const grantExpiresAt = refresh.exp * 1000;
      if (
        !Number.isSafeInteger(accessExpiresAt) ||
        !Number.isSafeInteger(grantExpiresAt) ||
        accessExpiresAt <= runtime.now() ||
        grantExpiresAt <= runtime.now()
      ) {
        return { failure: connectRequired };
      }
      return {
        value: {
          subject: access.sub,
          accessToken: tokens.value.access_token,
          refreshToken: tokens.value.refresh_token,
          accessExpiresAt,
          grantExpiresAt,
        },
      };
    } catch {
      return { failure: unavailable };
    }
  }

  return {
    exchangeCode: (code: string, verifier: string, redirectUri: string, signal: AbortSignal) =>
      exchange(
        {
          grant_type: "authorization_code",
          code,
          code_verifier: verifier,
          redirect_uri: redirectUri,
        },
        signal,
      ),
    refresh: (refreshToken: string, signal: AbortSignal) =>
      exchange(
        { grant_type: "refresh_token", refresh_token: refreshToken, scope: scopeString },
        signal,
      ),
  };
}
