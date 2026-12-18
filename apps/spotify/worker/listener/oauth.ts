import { Schema } from "effect";
import type { AuthRedirect, AuthStart } from "../../shared/listener";
import {
  allowedReturnTo,
  attemptLifetime,
  callbackPath,
  scopeString,
  sessionLifetime,
} from "./config";
import type { ListenerConfig, Runtime } from "./config";
import { digest, randomToken } from "./crypto";
import type { Cipher } from "./crypto";
import { sealGrant } from "./grant-store";
import { connectRequired, headers, reject, unavailable } from "./http";
import { oauthClient } from "./oauth-client";
import { cookie, newIdentity } from "./session";
import type { Session } from "./session";

const AuthAttempt = Schema.Struct({
  verifier_ciphertext: Schema.String,
  return_to: Schema.String,
  draft_id: Schema.NullOr(Schema.String),
});

function attemptContext(config: ListenerConfig, session: Session, state: string) {
  return JSON.stringify([
    "pkce",
    config.issuer,
    config.resource,
    config.clientId,
    session.id,
    session.generation,
    state,
  ]);
}

export async function startOAuth(
  config: ListenerConfig,
  cipher: Cipher,
  session: Session,
  requestOrigin: string,
  input: AuthStart,
  now: number,
) {
  if (!allowedReturnTo(input.returnTo)) {
    return reject(unavailable, 400);
  }
  if (requestOrigin !== config.origin) {
    const result: AuthRedirect = { url: `${config.origin}/${input.returnTo}` };
    return Response.json(result, { headers });
  }

  const state = randomToken();
  const stateHash = await digest(`state:${state}`);
  const verifier = randomToken();
  const ciphertext = await cipher.seal(attemptContext(config, session, stateHash), verifier);
  const [, insert] = await config.db.batch([
    config.db
      .prepare("DELETE FROM listener_auth_attempts WHERE session_id = ? AND generation = ?")
      .bind(session.id, session.generation),
    config.db
      .prepare(`
      INSERT INTO listener_auth_attempts (state, session_id, generation, verifier_ciphertext, return_to, draft_id, expires_at)
      SELECT ?, id, generation, ?, ?, ?, ? FROM listener_sessions
      WHERE id = ? AND generation = ? AND expires_at > ?
    `)
      .bind(
        stateHash,
        ciphertext,
        input.returnTo,
        input.draftId,
        now + attemptLifetime,
        session.id,
        session.generation,
        now,
      ),
    config.db
      .prepare(`
      UPDATE listener_sessions SET pending_state = ? WHERE id = ? AND generation = ? AND expires_at > ?
    `)
      .bind(stateHash, session.id, session.generation, now),
  ]);
  if (!insert?.meta.changes) {
    return reject(connectRequired);
  }

  const url = new URL(`${config.issuer}/oauth2/authorize`);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: `${config.origin}${callbackPath}`,
    response_type: "code",
    resource: config.resource,
    scope: scopeString,
    state,
    code_challenge: await digest(verifier),
    code_challenge_method: "S256",
  }).toString();
  const result: AuthRedirect = { url: url.href };
  return Response.json(result, { headers });
}

export async function finishOAuth(
  config: ListenerConfig,
  cipher: Cipher,
  session: Session,
  request: Request,
  url: URL,
  runtime: Runtime,
) {
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");
  if (
    url.origin !== config.origin ||
    !state ||
    !/^[A-Za-z0-9_-]{43}$/.test(state) ||
    url.searchParams.getAll("state").length !== 1 ||
    url.searchParams.getAll("code").length > 1 ||
    url.searchParams.getAll("error").length > 1 ||
    url.searchParams.getAll("iss").length > 1 ||
    (!code && !error) ||
    (code && error) ||
    (code && code.length > 2048) ||
    (url.searchParams.has("iss") && url.searchParams.get("iss") !== config.issuer)
  ) {
    return reject(connectRequired);
  }

  const stateHash = await digest(`state:${state}`);
  const now = runtime.now();
  const consumed = await config.db
    .prepare(`
    DELETE FROM listener_auth_attempts
    WHERE state = ? AND session_id = ? AND generation = ? AND expires_at > ?
      AND EXISTS (
        SELECT 1 FROM listener_sessions
        WHERE id = ? AND generation = ? AND expires_at > ? AND pending_state = ?
      )
    RETURNING verifier_ciphertext, return_to, draft_id
  `)
    .bind(
      stateHash,
      session.id,
      session.generation,
      now,
      session.id,
      session.generation,
      now,
      stateHash,
    )
    .first();
  if (!consumed) {
    return reject(connectRequired);
  }
  const attempt = Schema.decodeUnknownSync(AuthAttempt)(consumed);
  if (!allowedReturnTo(attempt.return_to)) {
    return reject(unavailable);
  }
  const location = `${config.origin}/${attempt.return_to}`;

  if (!code) {
    return new Response(null, { status: 303, headers: { ...headers, Location: location } });
  }

  const verifier = await cipher.open(
    attemptContext(config, session, stateHash),
    attempt.verifier_ciphertext,
  );
  const grant = await oauthClient(config, runtime).exchangeCode(
    code,
    verifier,
    `${config.origin}${callbackPath}`,
    request.signal,
  );
  if ("failure" in grant) {
    return reject(grant.failure);
  }

  const identity = await newIdentity();
  const encrypted = await sealGrant(config, cipher, identity, grant.value);
  const writtenAt = runtime.now();
  const expiresAt = Math.min(writtenAt + sessionLifetime, grant.value.grantExpiresAt);
  const written = await config.db
    .prepare(`
    UPDATE listener_sessions
    SET id = ?, generation = ?, expires_at = ?, grant_ciphertext = ?, access_expires_at = ?,
        draft_id = ?, pending_state = NULL, refresh_owner = NULL, refresh_deadline = NULL
    WHERE id = ? AND generation = ? AND expires_at > ? AND pending_state = ?
  `)
    .bind(
      identity.id,
      identity.generation,
      expiresAt,
      encrypted,
      grant.value.accessExpiresAt,
      attempt.draft_id,
      session.id,
      session.generation,
      writtenAt,
      stateHash,
    )
    .run();
  if (!written.meta.changes) {
    return reject(connectRequired);
  }
  return new Response(null, {
    status: 303,
    headers: {
      ...headers,
      "Set-Cookie": cookie(identity.token, expiresAt, writtenAt),
      Location: location,
    },
  });
}
