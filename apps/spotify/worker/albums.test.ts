import { Predicate, Schema } from "effect";
import { Miniflare } from "miniflare";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  SpotifyHttpError,
  SpotifyParseError,
  SpotifyTransportError,
} from "@planetaryescape/opensound";
import { collectSavedAlbums } from "./albums";
import { collectionScopes } from "../../../packages/spotify-api/token-store";
import { cooldownKeys } from "../../../packages/spotify-api/cooldown";
import { savedAlbumsKey } from "../../../packages/spotify-api/saved-albums";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "albums",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: { "index.js": { type: "esm", contents: "export default {}" } },
        },
        env: { HISTORY: { type: "d1", id: "albums-test" } },
      },
    },
  ],
});
const db = await runtime.getD1Database("HISTORY");
afterAll(() => runtime.dispose());
afterEach(() => vi.restoreAllMocks());
const secret = "PRIVATE_account_token_body_url";
const grant = () =>
  JSON.stringify({
    clientId: secret,
    access: secret,
    refresh: secret,
    expires: Date.now() + 3_600_000,
    scope: collectionScopes,
    accountId: secret,
  });
const emptyPage = { total: 0, offset: 0, next: null, items: [] };
const Envelope = Schema.Struct({
  transaction: Schema.optionalKey(Schema.String),
  type: Schema.optionalKey(Schema.String),
  level: Schema.optionalKey(Schema.String),
  message: Schema.optionalKey(Schema.String),
  tags: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
  items: Schema.optionalKey(Schema.Array(Schema.Unknown)),
  spans: Schema.optionalKey(Schema.Array(Schema.Struct({ description: Schema.String }))),
});
const decodeEnvelope = Schema.decodeUnknownSync(Schema.fromJsonString(Envelope));
const nestedCause = Schema.decodeUnknownSync(
  Schema.Struct({ cause: Schema.Struct({ cause: Schema.Unknown }) }),
);
let envelopes: Array<typeof Envelope.Type>;
let provider: (signal?: AbortSignal | null) => Promise<Response>;
let providerCalls: number;
let bodies: Array<string>;
beforeEach(async () => {
  await db.exec(
    "create table if not exists history_sync (source text, account_id text); delete from history_sync;",
  );
  await db.prepare("insert into history_sync values ('spotify', ?)").bind(secret).run();
  envelopes = [];
  bodies = [];
  providerCalls = 0;
  provider = async () => Response.json(emptyPage);
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const url = Predicate.hasProperty(input, "url") ? String(input.url) : String(input);
    if (url.includes("/envelope/")) {
      bodies.push(String(options?.body));
      const [, , payload] = String(options?.body).split("\n");
      if (!payload) {
        throw new Error("Missing envelope");
      }
      envelopes.push(decodeEnvelope(payload));
      return new Response(null);
    }
    providerCalls++;
    const signal =
      options?.signal ??
      (typeof input !== "string" && "signal" in input ? input.signal : undefined);
    return provider(signal);
  });
});
function storage() {
  const entries = new Map([["grant", grant()]]);
  return {
    entries,
    get: vi.fn(async (key: string) => entries.get(key) ?? null),
    put: vi.fn(async (key: string, value: string) => {
      entries.set(key, value);
    }),
  };
}
function failure(stage: string, category: string, reason: string, status?: number) {
  expect(envelopes).toHaveLength(3);
  const [event, transaction, metric] = envelopes;
  const tags = { operation: "spotify.albums", stage, reason, error_category: category };
  expect(event).toMatchObject({ tags });
  expect(event?.message).toBe("spotify.albums failed at " + stage);
  expect(transaction).toMatchObject({ transaction: "spotify.albums", tags });
  expect(transaction?.spans?.at(-1)?.description).toBe(stage);
  expect(metric).toMatchObject({ items: [{ attributes: { stage: { value: stage } } }, {}] });
  if (status === undefined) {
    expect(event?.tags).not.toHaveProperty("http_status");
  } else {
    expect(event?.tags?.http_status).toBe(status);
  }
  const serialized = bodies.join("\n");
  expect(serialized).not.toContain(secret);
  expect(serialized).not.toMatch(
    /apiMessage|exception|response|https:\/\/api\.spotify|accountId|accessToken|refreshToken/,
  );
}

it("reports grant storage failures at grant, retaining the cause locally", async () => {
  const store = storage();
  const cause = new Error(secret);
  store.get.mockImplementation(async (key) => {
    if (key === "grant") {
      throw cause;
    }
    return null;
  });
  await expect(collectSavedAlbums(store, db, 1000)).rejects.toMatchObject({
    message: "Saved albums unavailable",
    cause: { _tag: "SavedAlbumsStorageFailure", cause },
  });
  failure("grant", "storage", "storage");
  expect(providerCalls).toBe(0);
});

it("reports ownership mismatch before reading snapshots or provider", async () => {
  await db.exec("delete from history_sync");
  await expect(collectSavedAlbums(storage(), db, 1000)).rejects.toMatchObject({
    cause: { _tag: "SavedAlbumsOwnerMismatch" },
  });
  failure("ownership", "account-mismatch", "account-mismatch");
  expect(providerCalls).toBe(0);
});

it("reports ownership database failures at ownership", async () => {
  await db.exec("drop table history_sync");
  await expect(collectSavedAlbums(storage(), db, 1000)).rejects.toThrow("Saved albums unavailable");
  failure("ownership", "storage", "storage");
});

it.each([savedAlbumsKey, savedAlbumsKey + ":discovery"])(
  "reports snapshot read failure for %s",
  async (key) => {
    const store = storage();
    store.get.mockImplementation(async (name) => {
      if (name === key) {
        throw new Error(secret);
      }
      return store.entries.get(name) ?? null;
    });
    await expect(collectSavedAlbums(store, db, 1000)).rejects.toMatchObject({
      cause: {
        _tag: "SavedAlbumsFailure",
        cause: { _tag: "SavedAlbumsStorageFailure", cause: { message: secret } },
      },
    });
    failure("snapshot_read", "storage", "storage");
    expect(providerCalls).toBe(0);
  },
);

it("reports corrupt persisted snapshots as schema failures at snapshot_read", async () => {
  const store = storage();
  store.entries.set(savedAlbumsKey, JSON.stringify({ private: secret }));
  await expect(collectSavedAlbums(store, db, 1000)).rejects.toThrow("Saved albums unavailable");
  failure("snapshot_read", "schema", "storage");
});

it("reports network failure and preserves the installed typed provider cause", async () => {
  provider = async () => {
    throw new Error(secret);
  };
  const result = await collectSavedAlbums(storage(), db, 1000).catch((error: unknown) => error);
  expect(nestedCause(result).cause.cause).toBeInstanceOf(SpotifyTransportError);
  failure("provider", "network", "provider");
});

it.each([401, 403, 429, 500, 503])(
  "reports provider HTTP %s without provider body or URL",
  async (status) => {
    provider = async () =>
      Response.json(
        { error: { message: secret, status } },
        { status, headers: { "Retry-After": "60" } },
      );
    const result = await collectSavedAlbums(storage(), db, 1000).catch((error: unknown) => error);
    expect(nestedCause(result).cause.cause).toBeInstanceOf(SpotifyHttpError);
    failure("provider", "http", "provider", status);
  },
);

it("reports provider schema failures at provider with the typed parse cause", async () => {
  provider = async () => Response.json({ items: secret });
  const result = await collectSavedAlbums(storage(), db, 1000).catch((error: unknown) => error);
  expect(nestedCause(result).cause.cause).toBeInstanceOf(SpotifyParseError);
  failure("provider", "schema", "provider");
});

it.each([savedAlbumsKey, savedAlbumsKey + ":discovery"])(
  "reports snapshot write failure for %s",
  async (key) => {
    const store = storage();
    store.put.mockImplementation(async (name) => {
      if (name === key) {
        throw new Error(secret);
      }
    });
    await expect(collectSavedAlbums(store, db, 1000)).rejects.toThrow("Saved albums unavailable");
    failure("snapshot_write", "storage", "storage");
    expect(providerCalls).toBe(1);
  },
);

it("completes successful collection with the actual ordered lifecycle", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  const store = storage();
  await collectSavedAlbums(store, db, 1000);
  expect(providerCalls).toBe(1);
  expect(JSON.parse(store.entries.get(savedAlbumsKey) ?? "null")).toMatchObject({
    checked: 1000,
    completed: 1000,
    albums: [],
  });
  const transaction = envelopes.find((value) => value.type === "transaction");
  expect(transaction?.spans?.map((span: { description: string }) => span.description)).toEqual([
    "grant",
    "ownership",
    "snapshot_read",
    "provider",
    "snapshot_write",
  ]);
  expect(envelopes.some((value) => value.level === "error")).toBe(false);
});

it.each([
  null,
  JSON.stringify({
    clientId: secret,
    access: secret,
    refresh: secret,
    expires: 1,
    scope: "user-read-recently-played user-read-playback-state",
    accountId: secret,
  }),
])("preserves missing/insufficient consent skip", async (raw) => {
  const store = storage();
  if (raw === null) {
    store.entries.delete("grant");
  } else {
    store.entries.set("grant", raw);
  }
  await collectSavedAlbums(store, db, 1000);
  expect(providerCalls).toBe(0);
  expect(store.put).not.toHaveBeenCalled();
  expect(envelopes.some((value) => value.level === "error")).toBe(false);
});

it("preserves cooldown skip without starting a job or reading grant", async () => {
  const store = storage();
  store.entries.set(cooldownKeys.likes, "2000");
  await collectSavedAlbums(store, db, 1000);
  expect(store.get.mock.calls).toEqual([[cooldownKeys.likes]]);
  expect(envelopes).toEqual([]);
  expect(providerCalls).toBe(0);
});

it("reports the real Effect timeout without losing its typed cause", async () => {
  vi.useFakeTimers();
  try {
    provider = (signal) =>
      new Promise((_, reject) => {
        signal?.addEventListener(
          "abort",
          () => reject(new DOMException("Request aborted", "AbortError")),
          { once: true },
        );
      });
    const result = collectSavedAlbums(storage(), db, 1000).catch((error: unknown) => error);
    await vi.waitFor(() => expect(providerCalls).toBe(1));
    await vi.advanceTimersByTimeAsync(45_000);
    const error = await result;
    expect(error).toMatchObject({ cause: { _tag: "TimeoutError" } });
    failure("provider", "timeout", "timeout");
  } finally {
    vi.useRealTimers();
  }
});

it("returns to provider stage when an incremental scan fetches after snapshot writes", async () => {
  const store = storage();
  store.entries.set(
    savedAlbumsKey,
    JSON.stringify({
      checked: 1,
      completed: 1,
      albums: [
        {
          albumId: "A".repeat(22),
          title: secret,
          artist: secret,
          artists: [{ id: "B".repeat(22), name: secret }],
          totalTracks: 1,
          image: null,
          savedAt: 1,
        },
      ],
    }),
  );
  provider = async () => {
    if (providerCalls > 1) {
      throw new Error(secret);
    }
    return Response.json({
      total: 100,
      offset: 0,
      next: "https://PRIVATE_URL",
      items: Array.from({ length: 50 }, (_, n) => ({
        added_at: new Date(100 + n).toISOString(),
        album: {
          id: String(n).padStart(22, "0"),
          name: secret,
          artists: [{ id: "B".repeat(22), name: secret }],
        },
      })),
    });
  };
  await expect(collectSavedAlbums(store, db, 1000)).rejects.toThrow("Saved albums unavailable");
  expect(store.put).toHaveBeenCalled();
  expect(providerCalls).toBe(2);
  failure("provider", "network", "provider");
});

it("classifies unrecognized provider failures as bounded unknown, not raw error text", async () => {
  provider = async () => Response.json({ ...emptyPage, total: 1 });
  await expect(collectSavedAlbums(storage(), db, 1000)).rejects.toThrow("Saved albums unavailable");
  failure("provider", "unknown", "provider");
});

it("reports cooldown storage reads during provider fetch as storage, not network", async () => {
  const store = storage();
  let reads = 0;
  store.get.mockImplementation(async (key) => {
    if (key === cooldownKeys.likes && ++reads > 1) {
      throw new Error(secret);
    }
    return store.entries.get(key) ?? null;
  });
  await expect(collectSavedAlbums(store, db, 1000)).rejects.toMatchObject({
    cause: {
      cause: { _tag: "SpotifyTransportError" },
      storageCause: { _tag: "SavedAlbumsStorageFailure", cause: { message: secret } },
    },
  });
  expect(providerCalls).toBe(0);
  failure("provider", "storage", "storage");
});

it("reports a cooldown write failure after provider 429 as storage, not network", async () => {
  const store = storage();
  provider = async () => Response.json({ error: { message: secret } }, { status: 429 });
  store.put.mockImplementation(async (key) => {
    if (key === cooldownKeys.likes) {
      throw new Error(secret);
    }
  });
  await expect(collectSavedAlbums(store, db, 1000)).rejects.toMatchObject({
    cause: {
      cause: { _tag: "SpotifyTransportError" },
      storageCause: { _tag: "SavedAlbumsStorageFailure", cause: { message: secret } },
    },
  });
  expect(providerCalls).toBe(1);
  failure("provider", "storage", "storage");
});

it("does not promote best-effort cooldown detail write errors over provider HTTP failures", async () => {
  const store = storage();
  provider = async () => Response.json({ error: { message: secret } }, { status: 429 });
  store.put.mockImplementation(async (key, value) => {
    if (key === cooldownKeys.likes + ":detail") {
      throw new Error(secret);
    }
    store.entries.set(key, value);
  });
  await expect(collectSavedAlbums(store, db, 1000)).rejects.toMatchObject({
    cause: {
      cause: { _tag: "SpotifyHttpError", status: 429 },
      storageCause: undefined,
    },
  });
  failure("provider", "http", "provider", 429);
});
