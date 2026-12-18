import type { D1Database } from "@cloudflare/workers-types";
import type { MusicTargetEnv } from "../music-target";
import { Schema } from "effect";
import { AuthStart } from "../../shared/listener";

export interface ListenerEnv extends MusicTargetEnv {
  readonly LISTENER_STATE?: D1Database;
  readonly LISTENER_ORIGIN?: string;
  readonly GBFM_OAUTH_ISSUER?: string;
  readonly GBFM_MCP_RESOURCE?: string;
  readonly GBFM_CLIENT_ID?: string;
  readonly GBFM_CLIENT_SECRET?: string;
  readonly LISTENER_ENCRYPTION_KEYS?: string;
}

export const callbackPath = "/api/auth/gbfm/callback";
export const scopes = ["reminders:read", "reminders:write", "offline_access"];
export const scopeString = scopes.join(" ");
export const guestLifetime = 24 * 60 * 60_000;
export const sessionLifetime = 7 * guestLifetime;
export const attemptLifetime = 10 * 60_000;
export const refreshDeadline = 15_000;
export const commandDeadline = 15_000;
export const networkDeadline = 8000;

export interface Runtime {
  readonly now: () => number;
  readonly fetch: (input: string | URL | Request, init?: RequestInit) => Promise<Response>;
}

const safeHttps = (raw: string | undefined) => {
  if (!raw) {
    return null;
  }
  const url = URL.parse(raw);
  return url?.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash
    ? url
    : null;
};

export function listenerConfig(env: ListenerEnv) {
  const origin = safeHttps(env.LISTENER_ORIGIN);
  const issuer = safeHttps(env.GBFM_OAUTH_ISSUER);
  const resource = safeHttps(env.GBFM_MCP_RESOURCE);
  if (
    !env.LISTENER_STATE ||
    !env.GBFM_CLIENT_ID ||
    !env.GBFM_CLIENT_SECRET ||
    !env.LISTENER_ENCRYPTION_KEYS ||
    origin?.pathname !== "/" ||
    !issuer ||
    !resource ||
    issuer.origin !== resource.origin ||
    issuer.pathname.endsWith("/") ||
    resource.pathname !== "/mcp"
  ) {
    return null;
  }

  return {
    db: env.LISTENER_STATE,
    origin: origin.origin,
    issuer: issuer.href,
    resource: resource.href,
    clientId: env.GBFM_CLIENT_ID,
    clientSecret: env.GBFM_CLIENT_SECRET,
    encryptionKeys: env.LISTENER_ENCRYPTION_KEYS,
  };
}

export type ListenerConfig = NonNullable<ReturnType<typeof listenerConfig>>;

export function hasExactScopes(value: string) {
  const supplied = value.trim().split(/\s+/);
  return supplied.length === scopes.length && scopes.every((scope) => supplied.includes(scope));
}

export function allowedReturnTo(value: string) {
  return Schema.is(AuthStart.fields.returnTo)(value);
}
