import { Schema } from "effect";
import {
  AuthStart,
  CancelReminder,
  CreateReminder,
  RescheduleReminder,
  TargetInput,
} from "../../shared/listener";
import { Instant, MusicTarget, RequestId } from "../../shared/reminders";
import { resolveMusicTarget } from "../music-target";
import { callbackPath, listenerConfig } from "./config";
import type { ListenerEnv, Runtime } from "./config";
import { cipher } from "./crypto";
import { gbfmClient } from "./gbfm-client";
import type { ListInput } from "./gbfm-client";
import { activeGrant, invalidateGrant } from "./grant-store";
import {
  body,
  connectRequired,
  headers,
  notFound,
  parse,
  permissionRequired,
  reject,
  unavailable,
} from "./http";
import type { Result } from "./http";
import { finishOAuth, startOAuth } from "./oauth";
import { reminderRequests } from "./reminders";
import type { Intent } from "./reminders";
import { requestStore } from "./request-store";
import {
  browserSession,
  connected,
  createGuest,
  csrf,
  loadSession,
  rateLimit,
  sessionResponse,
} from "./session";

export type { ListenerEnv } from "./config";

const Empty = Schema.Struct({});
const CreateInput = Schema.Struct({ ...CreateReminder.fields, reminderDate: Schema.String });
const RescheduleInput = Schema.Struct({
  ...RescheduleReminder.fields,
  reminderDate: Schema.String,
});
const View = Schema.Literals(["upcoming", "sent", "cancelled"]);

function listInput(query: URLSearchParams): ListInput | undefined {
  const view = parse(View, query.get("view") ?? "upcoming");
  const rawLimit = query.get("limit") ?? "20";
  const cursor = query.get("cursor");
  if (!view || !/^(?:[1-9]|[1-4][0-9]|50)$/.test(rawLimit)) {
    return undefined;
  }
  if (cursor !== null && (cursor.length < 1 || cursor.length > 2048)) {
    return undefined;
  }
  for (const key of query.keys()) {
    if ((key !== "view" && key !== "limit" && key !== "cursor") || query.getAll(key).length !== 1) {
      return undefined;
    }
  }
  const limit = Number(rawLimit);
  return cursor === null ? { view, limit } : { view, limit, cursor };
}

function respond<T>(response: Result<T>) {
  return "failure" in response
    ? reject(response.failure)
    : Response.json(response.value, { headers });
}

export function createListenerHandler(runtime: Runtime) {
  return async (request: Request, env: ListenerEnv): Promise<Response> => {
    try {
      const config = listenerConfig(env);
      if (!config) {
        return reject(unavailable);
      }
      const url = new URL(request.url);
      const { pathname, origin } = url;
      const alias =
        config.origin === "https://music.guidefari.com" &&
        origin === "https://spotify.guidefari.com";
      if (origin !== config.origin && !alias) {
        return reject(permissionRequired);
      }

      const method = request.method;
      const now = runtime.now();
      const browser = await browserSession(request, config.db, now);
      const session = browser?.row;
      if (pathname === "/api/listener/session" && method === "GET") {
        if (browser) {
          return await sessionResponse(browser, now);
        }
        const limited = await rateLimit(request, config, "guest", 60, now);
        if (limited) {
          return reject(limited);
        }
        return await sessionResponse(await createGuest(config.db, now), now, true);
      }

      if (pathname === callbackPath && method === "GET") {
        if (!session || alias) {
          return reject(connectRequired);
        }
        return await finishOAuth(
          config,
          cipher(config.encryptionKeys),
          session,
          request,
          url,
          runtime,
        );
      }

      if (!browser || !session) {
        return reject(connectRequired);
      }
      if (
        method === "POST" &&
        (request.headers.get("Origin") !== origin ||
          request.headers.get("X-CSRF-Token") !== (await csrf(browser.token)))
      ) {
        return reject(permissionRequired);
      }

      if (method === "POST" && pathname === "/api/auth/gbfm/disconnect") {
        if (!(await body(request, Empty))) {
          return reject(unavailable, 400);
        }
        return await sessionResponse(await createGuest(config.db, now, session), now, true);
      }

      if (method === "POST" && pathname === "/api/auth/gbfm/start") {
        const input = await body(request, AuthStart);
        if (!input) {
          return reject(unavailable, 400);
        }
        const limited = await rateLimit(request, config, "auth", 15, now);
        if (limited) {
          return reject(limited);
        }
        return await startOAuth(config, cipher(config.encryptionKeys), session, origin, input, now);
      }

      const resolveTarget = async (value: string) =>
        parse(MusicTarget, await resolveMusicTarget(value, env)) ?? null;

      if (method === "POST" && pathname === "/api/listener/music-target") {
        const limited = await rateLimit(request, config, "target", 20, now);
        if (limited) {
          return reject(limited);
        }
        const input = await body(request, TargetInput);
        const target = input && (await resolveTarget(input.url));
        return target ? Response.json(target, { headers }) : reject({ kind: "invalid_target" });
      }

      const reminderPath = "/api/listener/reminders";
      const mutation = /^\/api\/listener\/reminders\/([^/]+)\/(reschedule|cancel)$/.exec(pathname);
      const statusPath = /^\/api\/listener\/requests\/([^/]+)$/.exec(pathname);
      let intent: Intent | undefined;
      let list: ListInput | undefined;
      let requestId: string | undefined;

      if (pathname === reminderPath && method === "GET") {
        list = listInput(url.searchParams);
        if (!list) {
          return reject(unavailable, 400);
        }
      } else if (statusPath && method === "GET") {
        requestId = parse(RequestId, statusPath[1]);
        if (!requestId) {
          return reject(notFound);
        }
      } else if (pathname === reminderPath && method === "POST") {
        const input = await body(request, CreateInput);
        if (!input) {
          return reject({ kind: "invalid_target" });
        }
        if (!parse(Instant, input.reminderDate)) {
          return reject({ kind: "invalid_time" });
        }
        intent = { operation: "create", input };
      } else if (mutation && method === "POST") {
        const reminderId = parse(RequestId, mutation[1])?.toLowerCase();
        if (!reminderId) {
          return reject(notFound);
        }
        if (mutation[2] === "reschedule") {
          const input = await body(request, RescheduleInput);
          if (!input) {
            return reject(unavailable, 400);
          }
          if (!parse(Instant, input.reminderDate)) {
            return reject({ kind: "invalid_time" });
          }
          intent = { operation: "reschedule", input, reminderId };
        } else {
          const input = await body(request, CancelReminder);
          if (!input) {
            return reject(unavailable, 400);
          }
          intent = { operation: "cancel", input, reminderId };
        }
      } else {
        return reject(notFound);
      }

      if (alias || !connected(session, now)) {
        return reject(connectRequired);
      }
      const limited = await rateLimit(request, config, "private", 120, now);
      if (limited) {
        return reject(limited);
      }
      const encryption = cipher(config.encryptionKeys);
      const grant = await activeGrant(config, encryption, session, runtime, request.signal);
      if ("failure" in grant) {
        return reject(grant.failure);
      }
      const client = gbfmClient(config, runtime, grant.value.token, request.signal, () =>
        invalidateGrant(config, session, grant.value),
      );
      const stillConnected = async () => {
        const current = await loadSession(config.db, session.id, runtime.now());
        return current?.generation === session.generation && connected(current, runtime.now());
      };

      if (list) {
        const outcome = await client.list(list);
        return (await stillConnected()) ? respond(outcome) : reject(connectRequired);
      }

      const operations = reminderRequests(
        requestStore(config, encryption, session),
        client,
        runtime,
        resolveTarget,
        stillConnected,
        browser.token,
      );
      if (requestId) {
        return respond(await operations.status(requestId));
      }
      if (intent) {
        return respond(await operations.submit(intent));
      }
      return reject(notFound);
    } catch {
      return reject(unavailable);
    }
  };
}

export const handleListener = createListenerHandler({
  now: Date.now,
  fetch: (...args) => fetch(...args),
});

export async function cleanupListener(env: ListenerEnv): Promise<void> {
  const db = env.LISTENER_STATE;
  if (!db) {
    return;
  }
  const now = Date.now();
  await db.batch([
    db
      .prepare(`
      DELETE FROM listener_auth_attempts WHERE state IN (
        SELECT state FROM listener_auth_attempts WHERE expires_at <= ? ORDER BY expires_at, state LIMIT 200
      )
    `)
      .bind(now),
    db
      .prepare(`
      DELETE FROM listener_sessions WHERE id IN (
        SELECT id FROM listener_sessions WHERE expires_at <= ? ORDER BY expires_at, id LIMIT 200
      )
    `)
      .bind(now),
    db
      .prepare(`
      DELETE FROM listener_reminder_requests WHERE request_id IN (
        SELECT request_id FROM listener_reminder_requests WHERE expires_at <= ? ORDER BY expires_at, request_id LIMIT 200
      )
    `)
      .bind(now),
    db
      .prepare(`
      DELETE FROM listener_rate_limits WHERE bucket IN (
        SELECT bucket FROM listener_rate_limits WHERE expires_at <= ? ORDER BY expires_at, bucket LIMIT 1000
      )
    `)
      .bind(now),
  ]);
}
