import { expect, it } from "@effect/vitest";
import { Effect, Fiber } from "effect";
import { TestClock } from "effect/testing";
import { MetadataCatalog, metadataCatalogLayer } from "./catalog-client";

const release = "https://musicbrainz.org/ws/2/release/?fmt=json";
const label = "https://musicbrainz.org/ws/2/label/example?fmt=json";
const wikidata = "https://query.wikidata.org/sparql?format=json";

function fixture(respond: (request: Request) => Response) {
  const entries = new Map<string, string>();
  const requests: Array<Request> = [];
  let now = 10_000;
  const store = {
    get: async (key: string) => entries.get(key) ?? null,
    put: async (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  const send = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      requests.push(request);
      return respond(request);
    },
    { preconnect: fetch.preconnect },
  );
  return {
    entries,
    requests,
    store,
    layer: metadataCatalogLayer(store, send, () => now),
    advance: (ms: number) => {
      now += ms;
    },
  };
}

it.effect(
  "shares MusicBrainz cooldowns across endpoints and fresh client instances without blocking Wikidata",
  () => {
    const f = fixture((request) =>
      request.url.includes("musicbrainz")
        ? new Response(null, { status: 503, headers: { "retry-after": "7200" } })
        : Response.json({ results: [] }),
    );
    return Effect.gen(function* () {
      const first = yield* MetadataCatalog.use((client) => client.get(release)).pipe(
        Effect.flip,
        Effect.provide(f.layer),
      );
      expect(first).toMatchObject({ reason: "status", status: 503, until: 7_210_000 });
      const blocked = yield* MetadataCatalog.use((client) => client.get(label)).pipe(
        Effect.flip,
        Effect.provide(f.layer),
      );
      expect(blocked).toMatchObject({ reason: "cooldown", until: first.until });
      const state = yield* MetadataCatalog.use((client) => client.limit(label)).pipe(
        Effect.provide(f.layer),
      );
      expect(state).toMatchObject({ failures: 1, until: first.until });
      yield* MetadataCatalog.use((client) => client.get(wikidata)).pipe(Effect.provide(f.layer));
      expect(f.requests).toHaveLength(2);
      expect(f.requests[0]?.headers.get("User-Agent")).toContain("GuidefariListeningRoom");
      expect(f.requests[0]?.headers.has("Authorization")).toBe(false);
      expect(f.requests[0]?.redirect).toBe("manual");
    });
  },
);

it.effect("increases backoff on later failures and resets it after recovery", () => {
  let healthy = false;
  const f = fixture(() =>
    healthy ? Response.json({ ok: true }) : new Response(null, { status: 429 }),
  );
  return Effect.gen(function* () {
    const client = yield* MetadataCatalog;
    expect(yield* client.get(release).pipe(Effect.flip)).toMatchObject({ until: 1_810_000 });
    f.advance(1_800_000);
    expect(yield* client.get(label).pipe(Effect.flip)).toMatchObject({ until: 5_410_000 });
    f.advance(3_600_000);
    healthy = true;
    expect(yield* client.get(release)).toEqual({ ok: true });
    expect(yield* client.limit(label)).toMatchObject({ failures: 0, until: 0 });
  }).pipe(Effect.provide(f.layer));
});

it.effect(
  "retries soon when the provider asks for a short wait, and backs off if it repeats",
  () => {
    const f = fixture(() => new Response(null, { status: 503, headers: { "retry-after": "1" } }));
    return Effect.gen(function* () {
      const client = yield* MetadataCatalog;
      expect(yield* client.get(release).pipe(Effect.flip)).toMatchObject({ until: 70_000 });
      f.advance(60_000);
      expect(yield* client.get(release).pipe(Effect.flip)).toMatchObject({ until: 190_000 });
    }).pipe(Effect.provide(f.layer));
  },
);

it.effect("honors HTTP-date Retry-After and safely defaults invalid values", () => {
  const f = fixture(
    () =>
      new Response(null, {
        status: 503,
        headers: { "retry-after": new Date(7_210_000).toUTCString() },
      }),
  );
  const invalid = fixture(
    () =>
      new Response(null, {
        status: 503,
        headers: { "retry-after": "999999999999999999999999999999999999" },
      }),
  );
  return Effect.gen(function* () {
    expect(
      yield* MetadataCatalog.use((client) => client.get(release)).pipe(
        Effect.flip,
        Effect.provide(f.layer),
      ),
    ).toMatchObject({ until: 7_210_000 });
    expect(
      yield* MetadataCatalog.use((client) => client.get(release)).pipe(
        Effect.flip,
        Effect.provide(invalid.layer),
      ),
    ).toMatchObject({ until: 1_810_000 });
  });
});

it.effect("paces requests across endpoints and does not send a cancelled waiter", () => {
  const f = fixture(() => Response.json({ ok: true }));
  return Effect.gen(function* () {
    const client = yield* MetadataCatalog;
    yield* client.get(release);
    const waiting = yield* client.get(label).pipe(Effect.forkScoped);
    yield* TestClock.adjust("1 second");
    expect(f.requests).toHaveLength(1);
    yield* Fiber.interrupt(waiting);
    expect(f.requests).toHaveLength(1);
    const next = yield* client.get(label).pipe(Effect.forkScoped);
    yield* TestClock.adjust("1100 millis");
    yield* Fiber.join(next);
    expect(f.requests).toHaveLength(2);
  }).pipe(Effect.provide(f.layer));
});

it.effect("fails closed for corrupt shared state and rejects unsupported URLs", () => {
  const f = fixture(() => Response.json({}));
  f.entries.set("catalog:limits:v1:musicbrainz", "broken");
  return Effect.gen(function* () {
    const client = yield* MetadataCatalog;
    expect(yield* client.get(release).pipe(Effect.flip)).toMatchObject({ reason: "storage" });
    expect(yield* client.get("https://example.com/").pipe(Effect.flip)).toMatchObject({
      reason: "unsupported",
    });
    expect(f.requests).toHaveLength(0);
  }).pipe(Effect.provide(f.layer));
});

it.effect("distinguishes malformed JSON from transport failures", () => {
  const invalid = fixture(() => new Response("{", { status: 200 }));
  const offline = fixture(() => {
    throw new TypeError("offline");
  });
  return Effect.gen(function* () {
    expect(
      yield* MetadataCatalog.use((client) => client.get(release)).pipe(
        Effect.flip,
        Effect.provide(invalid.layer),
      ),
    ).toMatchObject({ reason: "decode" });
    expect(
      yield* MetadataCatalog.use((client) => client.get(release)).pipe(
        Effect.flip,
        Effect.provide(offline.layer),
      ),
    ).toMatchObject({ reason: "transport" });
  });
});
