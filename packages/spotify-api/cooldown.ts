import { Effect, Option, Schema, Semaphore } from "effect";
import type { Store } from "./token-store";

export const spotifyGroups = ["history", "playback", "likes", "catalog"] as const;
export type SpotifyGroup = (typeof spotifyGroups)[number];
export const cooldownKeys: Record<SpotifyGroup, string> = {
  history: "spotify:cooldown:v2:history",
  playback: "spotify:cooldown:v2:playback",
  likes: "spotify:cooldown:v2:likes",
  catalog: "spotify:cooldown:v1",
};
export const catalogSpendKey = "spotify:spend:v1:catalog";
export const catalogDailyUnits = 400;
const dayMs = 86_400_000;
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
const Spend = Schema.Struct({
  since: Schema.Int,
  units: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});
const decodeSpend = Schema.decodeUnknownOption(Schema.fromJsonString(Spend));
export const SpotifyBlock = Schema.Struct({
  until: Schema.Int,
  kind: Schema.Literals(["quota", "rate", "budget", "unknown"]),
});
const decodeBlock = Schema.decodeUnknownOption(Schema.fromJsonString(SpotifyBlock));
const updates = new WeakMap<Store, Promise<void>>();
const apiPermit = Semaphore.makeUnsafe(1);

export function spotifyGroup(url: URL): SpotifyGroup {
  const path = url.pathname.replace(/^\/v1/, "");
  if (path === "/me/player/recently-played") {
    return "history";
  }
  if (path === "/me/player" || path.startsWith("/me/player/")) {
    return "playback";
  }
  return path === "/me" || path.startsWith("/me/") ? "likes" : "catalog";
}

async function deadline(store: Store, group: SpotifyGroup): Promise<number> {
  try {
    const stored = await store.get(cooldownKeys[group]);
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

export async function spotifyCooling(
  store: Store,
  group: SpotifyGroup,
  now: number,
): Promise<boolean> {
  return (await deadline(store, group)) > now;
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

async function pause(store: Store, group: SpotifyGroup, wanted: number): Promise<number> {
  const update = (updates.get(store) ?? Promise.resolve()).then(async () => {
    const until = Math.max(await deadline(store, group), wanted);
    try {
      await store.put(cooldownKeys[group], JSON.stringify(until));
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

export function deferSpotify(
  store: Store,
  group: SpotifyGroup,
  retryAfter: string | null,
  now: number,
): Promise<number> {
  return pause(store, group, retryDeadline(retryAfter, now));
}

async function recordDetail(
  store: Store,
  group: SpotifyGroup,
  detail: typeof SpotifyBlock.Type,
): Promise<void> {
  try {
    await store.put(`${cooldownKeys[group]}:detail`, JSON.stringify(detail));
  } catch {
    return;
  }
}

async function refusalKind(response: Response): Promise<(typeof SpotifyBlock.Type)["kind"]> {
  try {
    const parsed = decodeReason(await response.clone().text());
    if (Option.isSome(parsed)) {
      return parsed.value.error.reason === "QUOTA_EXCEEDED" ? "quota" : "rate";
    }
  } catch {
    return "unknown";
  }
  return "unknown";
}

async function chargeCatalog(store: Store, url: URL, now: number): Promise<void> {
  const cost = url.searchParams.get("ids")?.split(",").length ?? 1;
  let spend: typeof Spend.Type;
  try {
    const stored = decodeSpend(await store.get(catalogSpendKey));
    const current =
      Option.isSome(stored) && stored.value.since <= now && now - stored.value.since < dayMs
        ? stored.value
        : { since: now, units: 0 };
    spend = { since: current.since, units: current.units + cost };
    await store.put(catalogSpendKey, JSON.stringify(spend));
  } catch {
    throw new Error("Spotify budget storage unavailable");
  }
  if (spend.units >= catalogDailyUnits) {
    const until = await pause(store, "catalog", spend.since + dayMs);
    await recordDetail(store, "catalog", { until, kind: "budget" });
  }
}

export async function spotifyBlocks(store: Store, now: number) {
  const blocks = await Promise.all(
    spotifyGroups.map(async (group) => {
      const until = await deadline(store, group);
      if (until <= now) {
        return [];
      }
      const detail = decodeBlock(await store.get(`${cooldownKeys[group]}:detail`));
      const kind =
        Option.isSome(detail) && detail.value.until === until ? detail.value.kind : "unknown";
      return [{ group, until, kind }];
    }),
  );
  return blocks.flat();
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
      const group = spotifyGroup(url);
      const requestSignal =
        typeof input !== "string" && "signal" in input ? input.signal : undefined;
      const signal = init?.signal ?? requestSignal;
      checkCancelled(signal);
      await Effect.runPromise(apiPermit.take(1), { signal: signal ?? undefined });
      try {
        checkCancelled(signal);
        const until = await deadline(store, group);
        checkCancelled(signal);
        const now = clock();
        if (until > now) {
          return new Response(null, {
            status: 429,
            headers: { "retry-after": String(Math.ceil((until - now) / 1000)) },
          });
        }
        if (group === "catalog") {
          await chargeCatalog(store, url, now);
          checkCancelled(signal);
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
          const until = await deferSpotify(
            store,
            group,
            response.headers.get("retry-after"),
            clock(),
          );
          await recordDetail(store, group, { until, kind: await refusalKind(response) });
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
