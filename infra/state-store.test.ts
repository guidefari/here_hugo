import { expect, it } from "@effect/vitest";
import { STATE_STORE_VERSION } from "@alchemy.run/cloudflare/StateStore/Api";
import { StateEncryption } from "alchemy/State/StateEncryption";
import { Effect, Redacted } from "effect";
import { encodeState } from "alchemy/State/StateEncoding";
import type { PersistedState } from "alchemy/State/State";
import * as FetchHttpClient from "effect/http/FetchHttpClient";

import { connectExistingStateStore } from "./state-store.ts";

const scope = "/state/stacks/here-hugo/stages/prod";
const resource = {
  status: "created",
  fqn: "Site/Worker",
  logicalId: "Worker",
  instanceId: "retained",
  resourceType: "Cloudflare.Worker",
  providerVersion: 0,
  providerMode: "live",
  namespace: undefined,
  downstream: [],
  bindings: [],
  props: { name: "existing-worker" },
  attr: { workerId: "physical-id" },
} satisfies PersistedState;

const withStore = <A, E, R>(
  overrides: Readonly<
    Record<
      string,
      | {
          readonly status?: number;
          readonly value?: unknown;
          readonly text?: string;
        }
      | undefined
    >
  >,
  use: (
    url: string,
    requests: { method: string; path: string; body?: string }[],
  ) => Effect.Effect<A, E, R>,
  allowWrites = false,
) =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      const requests: { method: string; path: string; body?: string }[] = [];
      const defaults: Readonly<Record<string, unknown>> = {
        "/version": { version: STATE_STORE_VERSION },
        "/state/stacks": ["here-hugo"],
        [`${scope}/resources`]: ["Site/Worker"],
        [`${scope}/resources/Site%2FWorker`]: resource,
        [`${scope}/output`]: { url: "https://example.test" },
      };
      const server = Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        async fetch(request) {
          const path = decodeURIComponent(new URL(request.url).pathname);
          if (request.headers.get("authorization") !== "Bearer test-token")
            return new Response(null, { status: 401 });
          if (
            allowWrites &&
            request.method === "PUT" &&
            [scope + "/resources/Site%2FWorker", scope + "/output"].includes(path)
          ) {
            const body = await request.text();
            requests.push({ method: request.method, path, body });
            return new Response(body, { headers: { "content-type": "application/json" } });
          }
          requests.push({ method: request.method, path });
          if (request.method !== "GET") return new Response(null, { status: 405 });
          const override = overrides[path];
          if (override?.text !== undefined)
            return new Response(override.text, {
              status: override.status ?? 200,
            });
          return Response.json(override ? (override.value ?? null) : (defaults[path] ?? null), {
            status: override?.status ?? 200,
          });
        },
      });
      return { server, requests };
    }),
    ({ server, requests }) =>
      use(server.url.href, requests).pipe(Effect.provide(FetchHttpClient.layer)),
    ({ server }) => Effect.sync(() => server.stop(true)),
  );

it.live("connects to readable existing state without changing it", () =>
  withStore({}, (url, requests) =>
    Effect.gen(function* () {
      const state = yield* connectExistingStateStore({
        url,
        authToken: "test-token",
      });
      expect(
        yield* state.get({
          stack: "here-hugo",
          stage: "prod",
          fqn: "Site/Worker",
        }),
      ).toEqual(resource);
      expect(requests.every((request) => request.method === "GET")).toBe(true);
    }),
  ),
);

for (const status of [401, 403, 404, 500]) {
  it.live(`fails closed when the existing store returns HTTP ${status}`, () =>
    withStore(
      {
        "/version": { status },
      },
      (url, requests) =>
        Effect.gen(function* () {
          const error = yield* Effect.flip(
            connectExistingStateStore({ url, authToken: "test-token" }),
          );
          expect(error._tag).toBe("StateStoreError");
          expect(requests.length).toBeGreaterThan(0);
          expect(
            requests.every((request) => request.method === "GET" && request.path === "/version"),
          ).toBe(true);
        }),
    ),
  );
}

for (const [label, overrides] of Object.entries({
  "unknown version": { "/version": { text: "invalid JSON" } },
  "unsupported older version": { "/version": { value: { version: 7 } } },
  "newer version": { "/version": { value: { version: STATE_STORE_VERSION + 1 } } },
  "rejected bearer token": { "/state/stacks": { status: 401 } },
  "missing stack": { "/state/stacks": { value: ["another-stack"] } },
  "empty production state": { [`${scope}/resources`]: { value: [] } },
  "undecodable resource": {
    [`${scope}/resources/Site%2FWorker`]: { status: 500 },
  },
  "disappeared resource": {
    [`${scope}/resources/Site%2FWorker`]: { value: null },
  },
  "missing output": { [`${scope}/output`]: { value: null } },
})) {
  it.live(`does not initialize or upgrade state after ${label}`, () =>
    withStore(overrides, (url, requests) =>
      Effect.gen(function* () {
        const error = yield* Effect.flip(
          connectExistingStateStore({ url, authToken: "test-token" }),
        );
        expect(error._tag).toBe("StateStoreError");
        expect(requests.every((request) => request.method === "GET")).toBe(true);
      }),
    ),
  );
}

it.live("uses the v8 wire format without changing the shared store or sealing values", () =>
  withStore(
    { "/version": { value: { version: 8 } } },
    (url, requests) =>
      Effect.gen(function* () {
        const state = yield* connectExistingStateStore({ url, authToken: "test-token" });
        const value = { ...resource, attr: { secret: Redacted.make("test-only-value") } };
        yield* state.set({ stack: "here-hugo", stage: "prod", fqn: "Site/Worker", value });
        yield* state.setOutput({ stack: "here-hugo", stage: "prod", value });
        const writes = requests.filter((request) => request.method === "PUT");
        expect(writes).toHaveLength(2);
        for (const request of writes) {
          expect(request.body).toBe(JSON.stringify(encodeState(value)));
          expect(request.body).not.toContain("__alchemy_sealed__");
        }
        expect(
          requests.every(
            (request) =>
              request.path === "/version" ||
              request.path.startsWith(scope) ||
              request.path === "/state/stacks",
          ),
        ).toBe(true);
      }),
    true,
  ),
);

it.live("rejects v8 with a client-side encryption layer before reading or writing state", () =>
  withStore({ "/version": { value: { version: 8 } } }, (url, requests) =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(
        connectExistingStateStore({ url, authToken: "test-token" }).pipe(
          Effect.provideService(StateEncryption, {
            id: "test",
            generate: () => Effect.die("Encryption must not run"),
            unwrap: () => Effect.die("Decryption must not run"),
          }),
        ),
      );
      expect(failure.message).toContain("v8 is incompatible");
      expect(requests.map(({ path }) => path)).toEqual(["/version"]);
    }),
  ),
);
