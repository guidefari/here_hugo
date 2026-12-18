import { Schema } from "effect";
import type { D1Database } from "@cloudflare/workers-types";
import type { ListenerSession } from "../../shared/listener";
import { digest, randomToken } from "./crypto";
import { guestLifetime } from "./config";
import type { ListenerConfig } from "./config";
import { headers, parse } from "./http";

const cookieName = "__Host-listener";
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const SessionRow = Schema.Struct({
  id: Schema.String,
  generation: Schema.String,
  expires_at: Schema.Int,
  grant_ciphertext: Schema.NullOr(Schema.String),
  access_expires_at: Schema.NullOr(Schema.Int),
  draft_id: Schema.NullOr(Schema.String),
  refresh_owner: Schema.NullOr(Schema.String),
  refresh_deadline: Schema.NullOr(Schema.Int),
});
const sessionColumns = `
  id, generation, expires_at, grant_ciphertext, access_expires_at, draft_id,
  refresh_owner, refresh_deadline
`;

export type Session = typeof SessionRow.Type;
export interface BrowserSession {
  readonly token: string;
  readonly row: Session;
}

export async function loadSession(db: D1Database, id: string, now: number) {
  const row = await db
    .prepare(`SELECT ${sessionColumns} FROM listener_sessions WHERE id = ? AND expires_at > ?`)
    .bind(id, now)
    .first();
  return row ? Schema.decodeUnknownSync(SessionRow)(row) : undefined;
}

export async function browserSession(
  request: Request,
  db: D1Database,
  now: number,
): Promise<BrowserSession | undefined> {
  const values = request.headers
    .get("cookie")
    ?.split(";")
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(`${cookieName}=`));
  const token = values?.length === 1 ? values[0]?.slice(cookieName.length + 1) : undefined;
  if (!token || !tokenPattern.test(token)) {
    return undefined;
  }
  const row = await loadSession(db, await digest(`session:${token}`), now);
  return row ? { token, row } : undefined;
}

export async function newIdentity() {
  const token = randomToken();
  return { token, id: await digest(`session:${token}`), generation: crypto.randomUUID() };
}

export const csrf = (token: string) => digest(`csrf:${token}`);

export function cookie(token: string, expiresAt: number, now: number) {
  const lifetime = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  return `${cookieName}=${token}; Path=/; Max-Age=${lifetime}; Secure; HttpOnly; SameSite=Lax`;
}

export function connected(session: Session, now: number) {
  return (
    session.expires_at > now &&
    session.grant_ciphertext !== null &&
    (session.refresh_deadline === null || session.refresh_deadline > now)
  );
}

export async function sessionResponse(session: BrowserSession, now: number, setCookie = false) {
  const value: ListenerSession = {
    connected: connected(session.row, now),
    csrfToken: await csrf(session.token),
    draftId: session.row.draft_id,
  };
  const responseHeaders = new Headers(headers);
  if (setCookie) {
    responseHeaders.set("Set-Cookie", cookie(session.token, session.row.expires_at, now));
  }
  return Response.json(value, { headers: responseHeaders });
}

export async function createGuest(
  db: D1Database,
  now: number,
  prior?: Session,
): Promise<BrowserSession> {
  const identity = await newIdentity();
  const expiresAt = now + guestLifetime;
  const insert = db
    .prepare("INSERT INTO listener_sessions (id, generation, expires_at) VALUES (?, ?, ?)")
    .bind(identity.id, identity.generation, expiresAt);
  if (prior) {
    await db.batch([
      db
        .prepare("DELETE FROM listener_sessions WHERE id = ? AND generation = ?")
        .bind(prior.id, prior.generation),
      insert,
    ]);
  } else {
    await insert.run();
  }
  return {
    token: identity.token,
    row: {
      id: identity.id,
      generation: identity.generation,
      expires_at: expiresAt,
      grant_ciphertext: null,
      access_expires_at: null,
      draft_id: null,
      refresh_owner: null,
      refresh_deadline: null,
    },
  };
}

const Count = Schema.Struct({ count: Schema.Int });

export async function rateLimit(
  request: Request,
  config: ListenerConfig,
  route: string,
  maximum: number,
  now: number,
) {
  const expiresAt = (Math.floor(now / 60_000) + 1) * 60_000;
  const peer = request.headers.get("cf-connecting-ip") ?? "unknown";
  const key = await digest(JSON.stringify(["rate", config.encryptionKeys, route, peer]));
  const row = parse(
    Count,
    await config.db
      .prepare(`
    INSERT INTO listener_rate_limits (bucket, count, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(bucket) DO UPDATE
      SET count = CASE WHEN expires_at <= ? THEN 1 ELSE count + 1 END,
          expires_at = excluded.expires_at
      WHERE expires_at <= ? OR count < ?
    RETURNING count
  `)
      .bind(key, expiresAt, now, now, maximum)
      .first(),
  );
  return row
    ? null
    : { kind: "rate_limited" as const, retryAfterSeconds: Math.ceil((expiresAt - now) / 1000) };
}
