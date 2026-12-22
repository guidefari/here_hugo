import { expect, it } from "vitest";
import {
  catalogDailyUnits,
  catalogSpendKey,
  cooldownKeys,
  deferSpotify,
  spotifyBackgroundFetch,
  spotifyBlocks,
  spotifyCooling,
} from "./cooldown";
import type { Store } from "./token-store";

const now = Date.parse("2026-12-20T12:00:00Z");
const api = "https://api.spotify.com/v1/me/player/recently-played";
const cooldownKey = cooldownKeys.history;
const albums = (count: number) =>
  `https://api.spotify.com/v1/albums?ids=${Array.from({ length: count }, (_, i) => i).join(",")}`;

function memoryStore() {
  const entries = new Map<string, string>();
  const writes: Array<string> = [];
  const store: Store = {
    get: async (key) => entries.get(key) ?? null,
    put: async (key, value) => {
      writes.push(key);
      entries.set(key, value);
    },
  };
  return { store, entries, writes };
}

function provider(response: () => Response) {
  const calls: Array<{ input: Parameters<typeof fetch>[0]; init?: Parameters<typeof fetch>[1] }> =
    [];
  const send: typeof fetch = Object.assign(
    async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
      calls.push({ input, init });
      return response();
    },
    { preconnect: fetch.preconnect },
  );
  return { send, calls };
}

it("persists the actual 51151-second provider refusal before returning and across wrappers", async () => {
  const { store, entries, writes } = memoryStore();
  const refusal = new Response('{"error":{"reason":"QUOTA_EXCEEDED"}}', {
    status: 429,
    headers: { "retry-after": "51151" },
  });
  const { send, calls } = provider(() => refusal);
  const first = spotifyBackgroundFetch(store, send, () => now);
  expect(await first(api)).toBe(refusal);
  expect(entries.get(cooldownKey)).toBe(JSON.stringify(now + 51_151_000));
  expect(await spotifyCooling(store, "history", now)).toBe(true);
  const second = spotifyBackgroundFetch(store, send, () => now + 1500);
  expect(second.preconnect).toBe(send.preconnect);
  const suppressed = await second(api);
  expect(suppressed.status).toBe(429);
  expect(suppressed.headers.get("retry-after")).toBe("51150");
  expect((await second(new Request(api, { method: "POST" }))).status).toBe(429);
  expect(calls).toHaveLength(1);
  expect(writes).toEqual([cooldownKey, `${cooldownKey}:detail`]);
  expect(await refusal.text()).toBe('{"error":{"reason":"QUOTA_EXCEEDED"}}');
});

it.each([
  ["60", 60_000],
  [" 60 ", 60_000],
  ["0", 0],
  ["Sun, 20 Dec 2026 13:00:00 GMT", 3_600_000],
  [null, 1_800_000],
  ["", 1_800_000],
  ["nonsense", 1_800_000],
  ["-1", 1_800_000],
  ["1.5", 1_800_000],
  ["Infinity", 1_800_000],
  ["99999999999999999999", 1_800_000],
  ["Sat, 19 Dec 2026 12:00:00 GMT", 1_800_000],
])("parses Retry-After %s with a safe fallback", async (retryAfter, duration) => {
  const { store, entries } = memoryStore();
  expect(await deferSpotify(store, "history", retryAfter, now)).toBe(now + duration);
  expect(entries.get(cooldownKey)).toBe(JSON.stringify(now + duration));
});

it("never shortens a known future deadline, including concurrent updates", async () => {
  const { store, entries } = memoryStore();
  await Promise.all([
    deferSpotify(store, "history", "51151", now),
    deferSpotify(store, "history", "10", now),
    deferSpotify(store, "history", null, now),
  ]);
  expect(await deferSpotify(store, "history", "5", now + 1000)).toBe(now + 51_151_000);
  expect(entries.get(cooldownKey)).toBe(JSON.stringify(now + 51_151_000));
});

it("passes OAuth and other hosts through without consulting even an unavailable store", async () => {
  const store: Store = {
    get: async () => {
      throw new Error("private storage failure");
    },
    put: async () => {
      throw new Error("private storage failure");
    },
  };
  const { send, calls } = provider(() => new Response(null, { status: 429 }));
  const request = spotifyBackgroundFetch(store, send, () => now);
  const oauth = new Request("https://accounts.spotify.com/api/token", { method: "POST" });
  const init = { headers: { "content-type": "application/x-www-form-urlencoded" } };
  expect((await request(oauth, init)).status).toBe(429);
  expect((await request(new URL("https://api.spotify.com.example.org/read"))).status).toBe(429);
  expect(calls).toEqual([
    { input: oauth, init },
    { input: new URL("https://api.spotify.com.example.org/read"), init: undefined },
  ]);
});

it.each(["not-json", "null", '"123"', "{}", "-1", "1.5", "1e400"])(
  "fails closed on corrupt persisted state %s",
  async (corrupt) => {
    const { store, entries } = memoryStore();
    entries.set(cooldownKey, corrupt);
    const { send, calls } = provider(() => new Response());
    await expect(spotifyBackgroundFetch(store, send, () => now)(api)).rejects.toThrow(
      "Spotify cooldown storage invalid",
    );
    await expect(spotifyCooling(store, "history", now)).rejects.toThrow(
      "Spotify cooldown storage invalid",
    );
    await expect(deferSpotify(store, "history", "60", now)).rejects.toThrow(
      "Spotify cooldown storage invalid",
    );
    expect(calls).toHaveLength(0);
    expect(entries.get(cooldownKey)).toBe(corrupt);
  },
);

it("fails closed with sanitized errors when storage cannot be read or written", async () => {
  const { send, calls } = provider(
    () =>
      new Response(null, {
        status: 429,
        headers: { "retry-after": "60" },
      }),
  );
  const unreadable: Store = {
    get: async () => {
      throw new Error("secret https://private.invalid");
    },
    put: async () => {},
  };
  await expect(spotifyBackgroundFetch(unreadable, send, () => now)(api)).rejects.toThrow(
    /^Spotify cooldown storage unavailable$/,
  );
  expect(calls).toHaveLength(0);
  const unwritable: Store = {
    get: async () => null,
    put: async () => {
      throw new Error("secret https://private.invalid");
    },
  };
  await expect(spotifyBackgroundFetch(unwritable, send, () => now)(api)).rejects.toThrow(
    /^Spotify cooldown storage unavailable$/,
  );
  expect(calls).toHaveLength(1);
});

it("resumes exactly at expiry without deleting state or automatically retrying", async () => {
  const { store, writes } = memoryStore();
  await deferSpotify(store, "history", "60", now);
  let current = now + 59_999;
  const response = new Response("ready");
  const { send, calls } = provider(() => response);
  const request = spotifyBackgroundFetch(store, send, () => current);
  expect((await request(api)).status).toBe(429);
  expect(calls).toHaveLength(0);
  current = now + 60_000;
  expect(await spotifyCooling(store, "history", current)).toBe(false);
  expect(await request(api)).toBe(response);
  expect(calls).toHaveLength(1);
  expect(writes).toEqual([cooldownKey]);
});

it.each([
  ['{"error":{"reason":"QUOTA_EXCEEDED"}}', "quota"],
  ['{"error":{"reason":"RATE_LIMITED"}}', "rate"],
  ['{"error":{"status":429,"message":"Too many requests"}}', "rate"],
  ["not-json", "unknown"],
  ['{"error":null}', "unknown"],
  ['{"error":{"reason":123}}', "unknown"],
])("records only sanitized refusal detail for %s", async (body, kind) => {
  const { store, entries } = memoryStore();
  const { send } = provider(
    () =>
      new Response(body, {
        status: 429,
        headers: { "retry-after": "60" },
      }),
  );
  await spotifyBackgroundFetch(store, send, () => now)(api);
  expect(entries.get(`${cooldownKey}:detail`)).toBe(JSON.stringify({ until: now + 60_000, kind }));
});

it("keeps the deadline and response when optional detail persistence fails", async () => {
  const { store: base, entries } = memoryStore();
  const store: Store = {
    get: base.get,
    put: async (key, value) => {
      if (key !== cooldownKey) {
        throw new Error("private detail failure");
      }
      await base.put(key, value);
    },
  };
  const response = new Response("invalid", {
    status: 429,
    headers: { "retry-after": "60" },
  });
  const { send } = provider(() => response);
  expect(await spotifyBackgroundFetch(store, send, () => now)(api)).toBe(response);
  expect(entries.get(cooldownKey)).toBe(JSON.stringify(now + 60_000));
});

it("shares a permit across wrappers so a queued request sees the first provider refusal", async () => {
  const { store } = memoryStore();
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<Response>();
  let calls = 0;
  const send: typeof fetch = Object.assign(
    async () => {
      calls++;
      started.resolve();
      return finish.promise;
    },
    { preconnect: fetch.preconnect },
  );
  const first = spotifyBackgroundFetch(store, send, () => now)(api);
  await started.promise;
  const second = spotifyBackgroundFetch(store, send, () => now)(api);
  finish.resolve(new Response(null, { status: 429, headers: { "retry-after": "51151" } }));
  expect((await first).status).toBe(429);
  expect((await second).status).toBe(429);
  expect(calls).toBe(1);
});

it.each(["request", "init"])(
  "rejects already-aborted %s signals without provider calls",
  async (source) => {
    const { store } = memoryStore();
    const { send, calls } = provider(() => new Response());
    const controller = new AbortController();
    controller.abort();
    const request = spotifyBackgroundFetch(store, send, () => now);
    if (source === "request") {
      await expect(request(new Request(api, { signal: controller.signal }))).rejects.toThrow();
    } else {
      await expect(request(api, { signal: controller.signal })).rejects.toThrow();
    }
    expect(calls).toHaveLength(0);
  },
);

it("cancels a queued request without a deferred provider call and leaves OAuth unblocked", async () => {
  const { store } = memoryStore();
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<Response>();
  let calls = 0;
  const send: typeof fetch = Object.assign(
    async () => {
      calls++;
      started.resolve();
      return finish.promise;
    },
    { preconnect: fetch.preconnect },
  );
  const first = spotifyBackgroundFetch(store, send, () => now)(api);
  await started.promise;
  const controller = new AbortController();
  const second = spotifyBackgroundFetch(
    store,
    send,
    () => now,
  )(api, {
    signal: controller.signal,
  });
  const rejected = expect(second).rejects.toThrow();
  controller.abort();
  await rejected;
  const oauth = provider(() => new Response("oauth"));
  expect(
    await (
      await spotifyBackgroundFetch(store, oauth.send)("https://accounts.spotify.com/api/token")
    ).text(),
  ).toBe("oauth");
  finish.resolve(new Response("ok"));
  await first;
  expect(calls).toBe(1);
  expect((await spotifyBackgroundFetch(store, oauth.send, () => now)(api)).status).toBe(200);
});

it("keeps history, playback and likes running when album lookups are refused", async () => {
  const { store, entries } = memoryStore();
  const refused = provider(
    () =>
      new Response('{"error":{"reason":"QUOTA_EXCEEDED"}}', {
        status: 429,
        headers: { "retry-after": "76800" },
      }),
  );
  await spotifyBackgroundFetch(store, refused.send, () => now)(albums(20));
  expect(entries.get("spotify:cooldown:v1")).toBe(JSON.stringify(now + 76_800_000));
  const open = provider(() => new Response("ok"));
  const request = spotifyBackgroundFetch(store, open.send, () => now);
  expect((await request(albums(1))).status).toBe(429);
  for (const path of ["me/player/recently-played?limit=50", "me/player", "me/tracks"]) {
    expect((await request(`https://api.spotify.com/v1/${path}`)).status).toBe(200);
  }
  expect(open.calls).toHaveLength(3);
  expect(await spotifyBlocks(store, now)).toEqual([
    { group: "catalog", until: now + 76_800_000, kind: "quota" },
  ]);
  expect(await spotifyBlocks(store, now + 76_800_000)).toEqual([]);
});

it("counts every album in a batch and pauses only lookups until the day's window ends", async () => {
  const { store, entries } = memoryStore();
  const { send, calls } = provider(() => new Response("ok"));
  let current = now;
  const request = spotifyBackgroundFetch(store, send, () => current);
  for (let sent = 0; sent < catalogDailyUnits; sent += 20) {
    expect((await request(albums(20))).status).toBe(200);
    current += 300_000;
  }
  expect((await request(albums(20))).status).toBe(429);
  expect(calls).toHaveLength(catalogDailyUnits / 20);
  expect(await spotifyBlocks(store, current)).toEqual([
    { group: "catalog", until: now + 86_400_000, kind: "budget" },
  ]);
  expect((await request(api)).status).toBe(200);
  current = now + 86_400_000;
  expect((await request(albums(20))).status).toBe(200);
  expect(entries.get(catalogSpendKey)).toBe(JSON.stringify({ since: current, units: 20 }));
});
