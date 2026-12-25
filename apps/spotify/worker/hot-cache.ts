import type { Store } from "../../../packages/spotify-api/token-store";

interface KvLike extends Store {
  get(key: string, options?: { cacheTtl?: number }): Promise<string | null>;
  list?: unknown;
}

interface CacheEntry {
  readonly value: string | null;
  readonly expires: number;
}

const keyTtls = new Map<string, number>([
  ["spotify:likes:v1", 60_000],
  ["spotify:albums:v1", 60_000],
  ["spotify:artist-credits:v1", 60_000],
  ["labels:v1", 60_000],
  ["labels:facts:v1", 60_000],
  ["labels:plays:v1", 60_000],
  ["catalogue:public", 60_000],
  ["catalogue:enrichment", 60_000],
  ["apple:library:v1:track", 60_000],
  ["apple:library:v1:album", 60_000],
  ["apple:library:v1:artist", 60_000],
  ["recordings:directory:v1", 60_000],
  ["listening:forgotten:v1", 60_000],
  ["bandcamp:labels:v1", 60_000],
  ["bandcamp:played-labels:v1", 60_000],
  ["bandcamp:played-albums:v1", 60_000],
  ["spotify:comma-artists:v1", 60_000],
  ["listening:hidden", 30_000],
]);

export function ttlForKey(key: string): number {
  if (key.startsWith("atlas:v1:") || key.startsWith("recordings:v1:")) {
    return 3_600_000;
  }
  return keyTtls.get(key) ?? 0;
}

export function isLiveKv(store: Store): store is KvLike {
  return "list" in store && typeof store.list === "function";
}

export function memoizeByRaw<T>(parse: (raw: string) => T): (raw: string) => T {
  let lastRaw: string | null = null;
  let lastValue: T | undefined;
  return (raw: string) => {
    if (lastRaw === raw && lastValue !== undefined) {
      return lastValue;
    }
    const parsed = parse(raw);
    lastRaw = raw;
    lastValue = parsed;
    return parsed;
  };
}

export function memoizeByKey<K, T>(build: () => T): (key: K, same: (a: K, b: K) => boolean) => T {
  let hasLast = false;
  let lastKey: K | undefined;
  let lastValue: T | undefined;
  return (key: K, same: (a: K, b: K) => boolean) => {
    if (hasLast && lastKey !== undefined && lastValue !== undefined && same(lastKey, key)) {
      return lastValue;
    }
    const built = build();
    lastKey = key;
    lastValue = built;
    hasLast = true;
    return built;
  };
}

const isolateCache = new Map<string, CacheEntry>();
const isolateInflight = new Map<string, Promise<string | null>>();

export function invalidateHotKey(key: string) {
  isolateCache.delete(key);
}

export function clearHotCache() {
  isolateCache.clear();
  isolateInflight.clear();
}

export function createHotStore(
  store: Store,
  options?: {
    readonly entries?: Map<string, CacheEntry>;
    readonly inflight?: Map<string, Promise<string | null>>;
    readonly now?: () => number;
    readonly kvEdgeTtl?: boolean;
  },
): Store {
  const entries = options?.entries ?? isolateCache;
  const inflight = options?.inflight ?? isolateInflight;
  const now = options?.now ?? Date.now;
  const kv: KvLike | null = options?.kvEdgeTtl && isLiveKv(store) ? store : null;

  const wrapped: Store = {
    async get(key: string) {
      const ttl = ttlForKey(key);
      if (ttl <= 0) {
        return store.get(key);
      }
      const current = now();
      const cached = entries.get(key);
      if (cached && cached.expires > current) {
        return cached.value;
      }
      const pending = inflight.get(key);
      if (pending) {
        return pending;
      }
      const read = (
        kv ? kv.get(key, { cacheTtl: Math.max(60, Math.floor(ttl / 1000)) }) : store.get(key)
      ).then(
        (value) => {
          inflight.delete(key);
          entries.set(key, { value, expires: now() + ttl });
          return value;
        },
        (error: unknown) => {
          inflight.delete(key);
          throw error;
        },
      );
      inflight.set(key, read);
      return read;
    },
    async put(key: string, value: string, putOptions?: { expirationTtl: number }) {
      entries.delete(key);
      await store.put(key, value, putOptions);
    },
  };
  if (typeof store.delete === "function") {
    return {
      ...wrapped,
      async delete(key: string) {
        entries.delete(key);
        await store.delete?.(key);
      },
    };
  }
  return wrapped;
}

export function withServerTiming(response: Response, metric: string, durationMs: number): Response {
  const headers = new Headers(response.headers);
  headers.append("Server-Timing", `${metric};dur=${durationMs.toFixed(1)}`);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function edgeCached(
  options: {
    readonly cacheName: string;
    readonly cacheKey: string;
    readonly ttlSeconds: number;
    readonly ctx?: { waitUntil(task: Promise<unknown>): void } | undefined;
  },
  produce: () => Response | Promise<Response>,
): Promise<Response> {
  const start = performance.now();
  if (typeof caches === "undefined" || options.ttlSeconds <= 0) {
    const response = await produce();
    return withServerTiming(response, "worker", performance.now() - start);
  }
  const cache = await caches.open(options.cacheName);
  const request = new Request(options.cacheKey);
  const hit = await cache.match(request);
  if (hit) {
    const headers = new Headers(hit.headers);
    const clientControl = headers.get("X-Client-Cache-Control");
    if (clientControl !== null) {
      headers.set("Cache-Control", clientControl);
      headers.delete("X-Client-Cache-Control");
    }
    headers.append(
      "Server-Timing",
      `edge;desc="hit";dur=${(performance.now() - start).toFixed(1)}`,
    );
    return new Response(hit.body, { status: hit.status, headers });
  }
  const response = await produce();
  const elapsed = performance.now() - start;
  if (response.status === 200) {
    const copy = response.clone();
    const storeHeaders = new Headers(copy.headers);
    const originalControl = storeHeaders.get("Cache-Control");
    if (originalControl !== null) {
      storeHeaders.set("X-Client-Cache-Control", originalControl);
    }
    storeHeaders.set("Cache-Control", `public, max-age=${options.ttlSeconds}`);
    const entry = new Response(copy.body, { status: copy.status, headers: storeHeaders });
    const saving = cache.put(request, entry).catch(() => {});
    if (options.ctx) {
      options.ctx.waitUntil(saving);
    } else {
      await saving;
    }
  }
  return withServerTiming(response, 'worker;desc="miss"', elapsed);
}
