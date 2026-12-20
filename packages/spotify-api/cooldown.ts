import { Effect, Option, Schema, Semaphore } from "effect";
import type { Store } from "./token-store";

export const cooldownKey = "spotify:cooldown:v1";
const fallbackMs = 30 * 60 * 1000;
const Deadline = Schema.Number.check(
  Schema.isInt(),
  Schema.isGreaterThanOrEqualTo(0),
  Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER),
);
const decodeDeadline = Schema.decodeUnknownOption(Schema.fromJsonString(Deadline));
const decodeReason = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({ error: Schema.Struct({ reason: Schema.optionalKey(Schema.String) }) }),
  ),
);
const updates = new WeakMap<Store, Promise<void>>();
const apiPermit = Semaphore.makeUnsafe(1);

async function deadline(store: Store): Promise<number> {
  try {
    const stored = await store.get(cooldownKey);
    if (stored === null) {
      return 0;
    }
    const parsed = decodeDeadline(stored);
    if (Option.isSome(parsed)) {
      return parsed.value;
    }
  } catch {
    throw new Error("Spotify cooldown storage unavailable");
  }
  throw new Error("Spotify cooldown storage invalid");
}

export async function spotifyCooling(store: Store, now: number): Promise<boolean> {
  return (await deadline(store)) > now;
}

function retryDeadline(retryAfter: string | null, now: number): number {
  const value = retryAfter?.trim() ?? "";
  let until = Number.NaN;
  if (/^\d+$/.test(value)) {
    until = now + Number(value) * 1000;
  } else if (/^[A-Za-z]{3,9},? /.test(value)) {
    until = Date.parse(value);
  }
  if (!Number.isSafeInteger(until) || until < now) {
    return now + fallbackMs;
  }
  return until;
}

export async function deferSpotify(
  store: Store,
  retryAfter: string | null,
  now: number,
): Promise<number> {
  const update = (updates.get(store) ?? Promise.resolve()).then(async () => {
    const until = Math.max(await deadline(store), retryDeadline(retryAfter, now));
    try {
      await store.put(cooldownKey, JSON.stringify(until));
    } catch {
      throw new Error("Spotify cooldown storage unavailable");
    }
    return until;
  });
  updates.set(
    store,
    update.then(
      () => {},
      () => {},
    ),
  );
  return update;
}

async function recordDetail(store: Store, response: Response, until: number): Promise<void> {
  let kind = "unknown";
  try {
    const parsed = decodeReason(await response.clone().text());
    if (Option.isSome(parsed)) {
      kind = parsed.value.error.reason === "QUOTA_EXCEEDED" ? "quota" : "rate";
    }
  } catch {
    kind = "unknown";
  }
  try {
    await store.put(`${cooldownKey}:detail`, JSON.stringify({ until, kind }));
  } catch {
    return;
  }
}

function requestUrl(input: Parameters<typeof fetch>[0]): URL {
  if (typeof input === "string") {
    return new URL(input);
  }
  if ("url" in input) {
    return new URL(input.url);
  }
  return new URL(input.href);
}

function checkCancelled(signal: AbortSignal | null | undefined): void {
  if (signal?.aborted) {
    throw new DOMException("Request aborted", "AbortError");
  }
}

export function spotifyBackgroundFetch(
  store: Store,
  send: typeof fetch = fetch,
  clock: () => number = Date.now,
): typeof fetch {
  const request: typeof fetch = Object.assign(
    async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
      const url = requestUrl(input);
      if (url.hostname !== "api.spotify.com") {
        return send(input, init);
      }
      const requestSignal =
        typeof input !== "string" && "signal" in input ? input.signal : undefined;
      const signal = init?.signal ?? requestSignal;
      checkCancelled(signal);
      await Effect.runPromise(apiPermit.take(1), { signal: signal ?? undefined });
      try {
        checkCancelled(signal);
        const until = await deadline(store);
        checkCancelled(signal);
        const now = clock();
        if (until > now) {
          return new Response(null, {
            status: 429,
            headers: { "retry-after": String(Math.ceil((until - now) / 1000)) },
          });
        }
        let response: Response;
        try {
          response = await send(input, init);
        } catch {
          if (signal?.aborted) {
            throw new DOMException("Request aborted", "AbortError");
          }
          throw new Error("Spotify background request failed");
        }
        if (response.status === 429) {
          const deferred = await deferSpotify(store, response.headers.get("retry-after"), clock());
          await recordDetail(store, response, deferred);
        }
        return response;
      } finally {
        await Effect.runPromise(apiPermit.release(1));
      }
    },
    { preconnect: send.preconnect },
  );
  return request;
}
