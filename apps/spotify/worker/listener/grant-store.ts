import { Schema } from "effect";
import { refreshDeadline, scopeString } from "./config";
import type { ListenerConfig, Runtime } from "./config";
import type { Cipher } from "./crypto";
import { connectRequired, unavailable } from "./http";
import type { Result } from "./http";
import { Grant, oauthClient } from "./oauth-client";
import { connected, loadSession } from "./session";
import type { Session } from "./session";

function context(
  config: ListenerConfig,
  identity: { readonly id: string; readonly generation: string },
) {
  return JSON.stringify([
    "grant",
    config.issuer,
    config.resource,
    config.clientId,
    scopeString,
    identity.id,
    identity.generation,
  ]);
}

export function sealGrant(
  config: ListenerConfig,
  cipher: Cipher,
  identity: Session | { id: string; generation: string },
  grant: Grant,
) {
  return cipher.seal(context(config, identity), JSON.stringify(grant));
}

export interface AuthorizedGrant {
  readonly token: string;
  readonly ciphertext: string;
}

export async function invalidateGrant(
  config: ListenerConfig,
  session: Session,
  authorized: AuthorizedGrant,
) {
  await config.db
    .prepare(`
    UPDATE listener_sessions
    SET grant_ciphertext = NULL, access_expires_at = NULL
    WHERE id = ? AND generation = ? AND grant_ciphertext = ? AND refresh_owner IS NULL
  `)
    .bind(session.id, session.generation, authorized.ciphertext)
    .run();
}

export async function activeGrant(
  config: ListenerConfig,
  cipher: Cipher,
  initial: Session,
  runtime: Runtime,
  signal: AbortSignal,
): Promise<Result<AuthorizedGrant>> {
  const now = runtime.now();
  if (!initial.grant_ciphertext || !connected(initial, now)) {
    return { failure: connectRequired };
  }
  if (initial.refresh_owner) {
    return { failure: unavailable };
  }
  const grant = Schema.decodeUnknownSync(Schema.fromJsonString(Grant))(
    await cipher.open(context(config, initial), initial.grant_ciphertext),
  );
  if (grant.grantExpiresAt <= now) {
    return { failure: connectRequired };
  }
  if (grant.accessExpiresAt > now + 30_000) {
    return { value: { token: grant.accessToken, ciphertext: initial.grant_ciphertext } };
  }

  const owner = crypto.randomUUID();
  const claim = await config.db
    .prepare(`
    UPDATE listener_sessions SET refresh_owner = ?, refresh_deadline = ?
    WHERE id = ? AND generation = ? AND expires_at > ? AND grant_ciphertext = ? AND refresh_owner IS NULL
  `)
    .bind(
      owner,
      now + refreshDeadline,
      initial.id,
      initial.generation,
      now,
      initial.grant_ciphertext,
    )
    .run();
  if (!claim.meta.changes) {
    const current = await loadSession(config.db, initial.id, runtime.now());
    if (
      !current ||
      current.generation !== initial.generation ||
      !connected(current, runtime.now())
    ) {
      return { failure: connectRequired };
    }
    if (
      !current.refresh_owner &&
      current.access_expires_at !== null &&
      current.access_expires_at > runtime.now() + 30_000
    ) {
      return activeGrant(config, cipher, current, runtime, signal);
    }
    return { failure: unavailable };
  }

  try {
    const next = await oauthClient(config, runtime).refresh(grant.refreshToken, signal);
    if (
      "value" in next &&
      next.value.subject === grant.subject &&
      next.value.refreshToken !== grant.refreshToken
    ) {
      const encrypted = await sealGrant(config, cipher, initial, next.value);
      const writtenAt = runtime.now();
      const write = await config.db
        .prepare(`
        UPDATE listener_sessions
        SET grant_ciphertext = ?, access_expires_at = ?, expires_at = min(expires_at, ?),
            refresh_owner = NULL, refresh_deadline = NULL
        WHERE id = ? AND generation = ? AND refresh_owner = ? AND refresh_deadline > ? AND expires_at > ?
      `)
        .bind(
          encrypted,
          next.value.accessExpiresAt,
          next.value.grantExpiresAt,
          initial.id,
          initial.generation,
          owner,
          writtenAt,
          writtenAt,
        )
        .run();
      if (write.meta.changes) {
        return { value: { token: next.value.accessToken, ciphertext: encrypted } };
      }
    }
  } catch {
    // The rotating refresh token may already have been consumed.
  }

  await config.db
    .prepare(`
    UPDATE listener_sessions
    SET grant_ciphertext = NULL, access_expires_at = NULL,
        refresh_owner = NULL, refresh_deadline = NULL
    WHERE id = ? AND generation = ? AND refresh_owner = ?
  `)
    .bind(initial.id, initial.generation, owner)
    .run();
  return { failure: connectRequired };
}
