import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Schema } from "effect";
import { Miniflare, Response as WorkerResponse } from "miniflare";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { AuthRedirect, CommandReceipt, ListenerSession } from "../../shared/listener";
import type { Runtime } from "./config";
import { Command } from "./gbfm-client";
import { createListenerHandler } from "./index";
import type { ListenerEnv } from "./index";
import { base64url, digest } from "./crypto";

const origin = "https://music.guidefari.com";
const alias = "https://spotify.guidefari.com";
const issuer = "https://listener-issuer.test/auth";
const resource = "https://listener-issuer.test/mcp";
const scope = "reminders:read reminders:write offline_access";
const clientId = "listener-client";
const clientSecret = "fixture-only";
const encryptionKeys = JSON.stringify({
  active: "test",
  keys: { test: base64url(new Uint8Array(32).fill(42)) },
});

const bundle = await Bun.build({
  entrypoints: [fileURLToPath(new URL("./index.ts", import.meta.url))],
  target: "browser",
});
const listenerModule = bundle.outputs[0];
if (!listenerModule) {
  throw new Error("Missing listener Worker bundle");
}

let outbound: FixtureServer | undefined;

type FixtureServer = (request: Request) => Promise<Response>;

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "listener",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "main.js",
          modules: {
            "main.js": {
              type: "esm",
              contents: `
                import { handleListener } from "./listener.js";
                export default {
                  fetch(request, env) {
                    const headers = new Headers(request.headers);
                    const origin = headers.get("x-fixture-origin");
                    if (origin) headers.set("origin", origin);
                    return handleListener(new Request(request, { headers }), env);
                  }
                };
              `,
            },
            "listener.js": { type: "esm", contents: await listenerModule.text() },
          },
        },
        env: {
          LISTENER_STATE: { type: "d1", id: "listener-test" },
          LISTENER_ORIGIN: { type: "text", value: origin },
          GBFM_OAUTH_ISSUER: { type: "text", value: issuer },
          GBFM_MCP_RESOURCE: { type: "text", value: resource },
          GBFM_CLIENT_ID: { type: "text", value: clientId },
          GBFM_CLIENT_SECRET: { type: "text", value: clientSecret },
          LISTENER_ENCRYPTION_KEYS: { type: "text", value: encryptionKeys },
        },
      },
      dev: {
        outboundService: {
          type: "fetcher",
          async handler(request) {
            if (!outbound) {
              return new WorkerResponse(null, { status: 503 });
            }
            const response = await outbound(
              new Request(request.url, {
                method: request.method,
                headers: Object.fromEntries(request.headers),
                body: await request.text(),
              }),
            );
            return new WorkerResponse(await response.text(), {
              status: response.status,
              headers: Object.fromEntries(response.headers),
            });
          },
        },
      },
    },
  ],
});
const db = await runtime.getD1Database("LISTENER_STATE");
const startTime = Date.parse("2030-01-01T00:00:00Z");
const albumId = "4LH4d3cOWNNsVw41Gqt2kv";
const musicUrl = `https://open.spotify.com/album/${albumId}`;
const callback = "/api/auth/gbfm/callback";

const Rpc = Schema.Struct({
  jsonrpc: Schema.Literal("2.0"),
  id: Schema.String,
  method: Schema.Literals(["tools/list", "tools/call"]),
  params: Schema.Struct({
    name: Schema.optionalKey(Schema.String),
    arguments: Schema.optionalKey(Schema.Unknown),
    _meta: Schema.Record(Schema.String, Schema.Unknown),
  }),
});

beforeAll(async () => {
  const migration = await readFile(
    new URL("./migrations/0001_listener_state.sql", import.meta.url),
    "utf8",
  );
  for (const statement of migration.split(";").filter((sql) => sql.trim())) {
    await db.prepare(statement).run();
  }
});
beforeEach(async () => {
  await db.batch([
    db.prepare("DROP TRIGGER IF EXISTS fixture_receipt_failure"),
    db.prepare("DELETE FROM listener_reminder_requests"),
    db.prepare("DELETE FROM listener_sessions"),
    db.prepare("DELETE FROM listener_rate_limits"),
  ]);
});
afterAll(() => runtime.dispose());

function hold() {
  const entered = Promise.withResolvers<void>();
  const proceed = Promise.withResolvers<void>();
  return {
    entered: entered.promise,
    proceed: () => proceed.resolve(),
    pause: () => {
      entered.resolve();
      return proceed.promise;
    },
  };
}

function fixture(initialTime = startTime) {
  let now = initialTime;
  let metadataReads = 0;
  let refreshes = 0;
  let documentTitle = "The Dark Side of the Moon";
  let eligibility = "allowed";
  let audience = resource;
  let refreshHold: ReturnType<typeof hold> | undefined;
  let commandHold: ReturnType<typeof hold> | undefined;
  let dropCommandReply = false;
  let dropRefreshReply = false;
  const oauthCodes = new Map<string, { challenge: string; owner: string }>();
  const accessTokens = new Map<string, { owner: string; exp: number }>();
  const refreshTokens = new Map<string, { owner: string; exp: number }>();
  const revoked = new Set<string>();
  const commands: Array<Command> = [];
  const receipts = new Map<
    string,
    { reminderId: string; commandRevision: number; dispatchState: string; reminderDate: string }
  >();
  const pages: Array<{ owner: string; input: unknown }> = [];

  function tokens(owner: string) {
    const accessToken = `fixture-access-${crypto.randomUUID()}`;
    const refreshToken = `fixture-refresh-${crypto.randomUUID()}`;
    accessTokens.set(accessToken, { owner, exp: Math.floor(now / 1000) + 900 });
    refreshTokens.set(refreshToken, { owner, exp: Math.floor(now / 1000) + 30 * 86_400 });
    return Response.json({
      access_token: accessToken,
      refresh_token: refreshToken,
      scope,
      expires_in: 900,
      token_type: "Bearer",
    });
  }

  const server: Runtime["fetch"] = async (input, init) => {
    const request = new Request(input, init);
    if (request.url === `${issuer}/oauth2/token` || request.url === `${issuer}/oauth2/introspect`) {
      if (request.headers.get("authorization") !== `Basic ${btoa(`${clientId}:${clientSecret}`)}`) {
        return Response.json({ error: "invalid_client" }, { status: 401 });
      }
      const form = new URLSearchParams(await request.text());
      if (request.url.endsWith("/introspect")) {
        const token = form.get("token") ?? "";
        const isAccess = form.get("token_type_hint") === "access_token";
        const claims = (isAccess ? accessTokens : refreshTokens).get(token);
        if (!claims || revoked.has(claims.owner)) {
          return Response.json({ active: false });
        }
        const profile = {
          active: true,
          sub: claims.owner,
          exp: claims.exp,
          client_id: clientId,
          iss: issuer,
          scope,
        };
        return Response.json(isAccess ? { ...profile, aud: audience } : profile);
      }
      if (form.get("resource") !== resource) {
        return Response.json({ error: "invalid_target" }, { status: 400 });
      }
      if (form.get("grant_type") === "refresh_token") {
        refreshes++;
        const refresh = form.get("refresh_token") ?? "";
        const existing = refreshTokens.get(refresh);
        if (!existing || revoked.has(existing.owner) || !refreshTokens.delete(refresh)) {
          return Response.json({ error: "invalid_grant" }, { status: 400 });
        }
        await refreshHold?.pause();
        if (dropRefreshReply) {
          throw new Error("Fixture drops the rotating refresh reply");
        }
        return tokens(existing.owner);
      }
      const code = form.get("code") ?? "";
      const auth = oauthCodes.get(code);
      if (
        form.get("grant_type") !== "authorization_code" ||
        form.get("redirect_uri") !== `${origin}${callback}` ||
        !auth ||
        auth.challenge !== (await digest(form.get("code_verifier") ?? "")) ||
        !oauthCodes.delete(code)
      ) {
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      }
      return tokens(auth.owner);
    }

    if (request.url !== resource || request.method !== "POST") {
      return new Response(null, { status: 404 });
    }
    const access = accessTokens.get(
      (request.headers.get("authorization") ?? "").replace(/^Bearer /, ""),
    );
    if (!access || access.exp <= now / 1000 || revoked.has(access.owner)) {
      return new Response(null, { status: 401 });
    }
    const rpc = Schema.decodeUnknownSync(Rpc)(await request.json());
    if (
      request.headers.get("mcp-protocol-version") !== "2026-07-28" ||
      request.headers.get("mcp-method") !== rpc.method ||
      rpc.params._meta["io.modelcontextprotocol/protocolVersion"] !== "2026-07-28"
    ) {
      return new Response(null, { status: 400 });
    }
    const result = (result: unknown) => Response.json({ jsonrpc: "2.0", id: rpc.id, result });
    const success = (structuredContent: unknown) => result({ content: [], structuredContent });
    const failure = (code: string, message: string) =>
      result({
        isError: true,
        content: [{ type: "text", text: JSON.stringify({ _tag: "McpToolError", code, message }) }],
      });
    if (rpc.method === "tools/list") {
      return result({
        tools: ["create_music_reminder", "reschedule_music_reminder", "cancel_music_reminder"].map(
          (name) => ({ name }),
        ),
      });
    }
    if (request.headers.get("mcp-name") !== rpc.params.name) {
      return new Response(null, { status: 400 });
    }
    if (rpc.params.name === "list_listening_reminders") {
      pages.push({ owner: access.owner, input: rpc.params.arguments });
      return success({ reminders: [], deliveryEligibility: eligibility, nextCursor: null });
    }
    const command = Schema.decodeUnknownSync(Command)({
      operation: rpc.params.name,
      input: rpc.params.arguments,
    });
    commands.push(command);
    await commandHold?.pause();
    const key = `${access.owner}:${command.input.requestId}`;
    const previous = receipts.get(key);
    if (previous) {
      return success(previous);
    }
    if (eligibility !== "allowed" && command.operation !== "cancel_music_reminder") {
      return failure(eligibility, "Private provider detail ignored by the browser");
    }
    if (command.operation === "reschedule_music_reminder") {
      return failure("conflict", "Reminder changed.");
    }
    if (command.operation === "cancel_music_reminder") {
      return failure("conflict", "delivery_may_have_started: not recallable");
    }
    if (Date.parse(command.input.reminderDate) <= now) {
      return failure("invalid_time", "Choose a future time.");
    }
    const receipt = {
      reminderId: crypto.randomUUID(),
      commandRevision: 1,
      dispatchState: "open",
      reminderDate: command.input.reminderDate,
    };
    receipts.set(key, receipt);
    if (dropCommandReply) {
      throw new Error("Fixture drops an acknowledgement after commit");
    }
    return success(receipt);
  };

  const env: ListenerEnv = {
    LISTENER_STATE: db,
    LISTENER_ORIGIN: origin,
    GBFM_OAUTH_ISSUER: issuer,
    GBFM_MCP_RESOURCE: resource,
    GBFM_CLIENT_ID: clientId,
    GBFM_CLIENT_SECRET: clientSecret,
    LISTENER_ENCRYPTION_KEYS: encryptionKeys,
    CURRENT: {
      get: async () => null,
      put: async () => {
        throw new Error("CURRENT is read-only for listeners");
      },
    },
    fetch: async () => {
      metadataReads++;
      const entity = {
        id: albumId,
        uri: `spotify:album:${albumId}`,
        type: "album",
        title: documentTitle,
        subtitle: "Pink Floyd",
        visualIdentity: { image: [] },
      };
      return new Response(
        `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { state: { data: { entity } } } } })}</script>`,
        {
          headers: { "Content-Type": "text/html" },
        },
      );
    },
  };
  const handle = createListenerHandler({ now: () => now, fetch: server });
  function browser(
    host = origin,
    send: (request: Request) => Promise<Pick<Response, "status" | "headers" | "json">> = (
      request,
    ) => handle(request, env),
  ) {
    let cookie = "";
    let session: typeof ListenerSession.Type | undefined;
    const call = async (path: string, body?: Schema.Json, extra?: HeadersInit) => {
      const headers = new Headers(extra);
      if (cookie && !headers.has("cookie")) {
        headers.set("cookie", cookie);
      }
      if (body && !headers.has("origin")) {
        headers.set("origin", host);
      }
      if (body && session && !headers.has("x-csrf-token")) {
        headers.set("x-csrf-token", session.csrfToken);
      }
      if (body) {
        headers.set("content-type", "application/json");
      }
      const init: RequestInit = body
        ? { method: "POST", headers, body: JSON.stringify(body) }
        : { headers };
      const response = await send(new Request(`${host}${path}`, init));
      const setCookie = response.headers.get("set-cookie");
      if (setCookie) {
        cookie = setCookie.split(";")[0] ?? "";
      }
      return response;
    };
    return {
      call,
      cookie: () => cookie,
      async session() {
        const response = await call("/api/listener/session");
        session = Schema.decodeUnknownSync(ListenerSession)(await response.json());
        return session;
      },
      async start(owner: string, draftId: string | null = null) {
        const reply = await call("/api/auth/gbfm/start", { draftId, returnTo: "#/upcoming" });
        const redirect = Schema.decodeUnknownSync(AuthRedirect)(await reply.json());
        const authorization = new URL(redirect.url);
        if (host === alias) {
          return { authorization, path: "" };
        }
        const challenge = authorization.searchParams.get("code_challenge") ?? "";
        const state = authorization.searchParams.get("state") ?? "";
        const code = crypto.randomUUID();
        oauthCodes.set(code, { challenge, owner });
        return {
          authorization,
          path: `${callback}?${new URLSearchParams({ code, state, iss: issuer })}`,
        };
      },
    };
  }

  async function connect(owner: string) {
    const b = browser();
    await b.session();
    expect((await b.call((await b.start(owner)).path)).status).toBe(303);
    expect((await b.session()).connected).toBe(true);
    return b;
  }

  return {
    browser,
    connect,
    commands,
    receipts,
    pages,
    server: (request: Request) => server(request),
    advance: (ms: number) => {
      now += ms;
    },
    title: (title: string) => {
      documentTitle = title;
    },
    changeEligibility: (state: string) => {
      eligibility = state;
    },
    audience: (value: string) => {
      audience = value;
    },
    revoke: (owner: string) => revoked.add(owner),
    metadataReads: () => metadataReads,
    refreshes: () => refreshes,
    holdRefresh: () => {
      refreshHold = hold();
      return refreshHold;
    },
    holdCommand: () => {
      commandHold = hold();
      return commandHold;
    },
    dropReply: () => {
      dropCommandReply = true;
    },
    dropRefreshReply: () => {
      dropRefreshReply = true;
    },
  };
}

function intent(after = 60_000) {
  return {
    requestId: crypto.randomUUID(),
    url: musicUrl,
    reminderDate: new Date(startTime + after).toISOString(),
    notes: "Private fixture note",
  };
}

const reminders = "/api/listener/reminders";
const requestStatus = (requestId: string) => `/api/listener/requests/${requestId}`;

it("connects and reads Upcoming without following credentialed redirects in workerd", async () => {
  const gbfm = fixture(Date.now());
  const worker = await runtime.getWorker("listener");
  const browser = gbfm.browser(origin, async (request) => {
    const headers = new Headers(request.headers);
    const requestOrigin = headers.get("origin");
    if (requestOrigin) {
      headers.set("x-fixture-origin", requestOrigin);
      headers.delete("origin");
    }
    const response = await worker.fetch(request.url, {
      method: request.method,
      redirect: "manual",
      headers: Object.fromEntries(headers),
      body: request.body ? await request.text() : null,
    });
    return {
      status: response.status,
      headers: new Headers(Object.fromEntries(response.headers)),
      json: () => response.json(),
    };
  });
  const paths: Array<string> = [];
  let redirectedPath: string | undefined = "/auth/oauth2/token";
  outbound = (request) => {
    const path = new URL(request.url).pathname;
    paths.push(path);
    if (path === redirectedPath) {
      return Promise.resolve(Response.redirect("https://unexpected.test/receive", 307));
    }
    return gbfm.server(request);
  };
  try {
    await browser.session();
    const redirected = await browser.start("workerd");
    expect((await browser.call(redirected.path)).status).toBe(503);
    expect(paths.splice(0)).toEqual(["/auth/oauth2/token"]);

    redirectedPath = undefined;
    const flow = await browser.start("workerd");
    expect((await browser.call(flow.path)).status).toBe(303);
    expect((await browser.session()).connected).toBe(true);
    expect((await browser.call(reminders)).status).toBe(200);
    expect(paths).toEqual([
      "/auth/oauth2/token",
      "/auth/oauth2/introspect",
      "/auth/oauth2/introspect",
      "/mcp",
    ]);

    redirectedPath = "/mcp";
    paths.length = 0;
    expect((await browser.call(reminders)).status).toBe(503);
    expect(paths).toEqual(["/mcp"]);
  } finally {
    outbound = undefined;
  }
});

it("binds OAuth state to the initiating browser, rotates session and CSRF, and never schedules during callback", async () => {
  const f = fixture();
  const browser = f.browser();
  const other = f.browser();
  const guest = await browser.session();
  const originalCookie = browser.cookie();
  await other.session();
  const draftId = crypto.randomUUID();
  expect(
    (
      await browser.call(
        "/api/auth/gbfm/start",
        { draftId, returnTo: "#/upcoming" },
        { origin: "https://untrusted.test" },
      )
    ).status,
  ).toBe(403);
  expect(
    (await browser.call("/api/auth/gbfm/start", { draftId, returnTo: "https://untrusted.test/" }))
      .status,
  ).toBe(400);
  const flow = await browser.start("alice", draftId);
  expect(flow.authorization.origin + flow.authorization.pathname).toBe(
    `${issuer}/oauth2/authorize`,
  );
  expect(Object.fromEntries(flow.authorization.searchParams)).toMatchObject({
    client_id: clientId,
    scope,
    resource,
    code_challenge_method: "S256",
    redirect_uri: `${origin}${callback}`,
  });
  expect(flow.authorization.href).not.toContain(draftId);
  expect((await other.call(flow.path)).status).toBe(401);
  const returned = await browser.call(flow.path);
  expect(returned.status).toBe(303);
  expect(returned.headers.get("Location")).toBe(`${origin}/#/upcoming`);
  expect(returned.headers.get("Cache-Control")).toContain("no-store");
  for (const attribute of ["__Host-listener=", "Path=/", " Secure", " HttpOnly", " SameSite=Lax"]) {
    expect(returned.headers.get("Set-Cookie")).toContain(attribute);
  }
  const connected = await browser.session();
  expect(connected).toMatchObject({ connected: true, draftId });
  expect(connected.csrfToken).not.toBe(guest.csrfToken);
  expect(browser.cookie()).not.toBe(originalCookie);
  expect((await browser.call(flow.path)).status).toBe(401);
  expect(
    (await browser.call(reminders, intent(), { "x-csrf-token": guest.csrfToken })).status,
  ).toBe(403);
  expect((await browser.call(reminders, { ...intent(), userId: "somebody-else" })).status).toBe(
    400,
  );
  expect(f.commands).toEqual([]);
  const stored = JSON.stringify(await db.prepare("SELECT * FROM listener_sessions").all());
  expect(stored).not.toContain("fixture-access-");
  expect(stored).not.toContain("fixture-refresh-");
  expect(stored).not.toContain(browser.cookie().slice("__Host-listener=".length));
});

it("rejects a grant for the wrong resource and canonicalizes the alias without an OAuth attempt", async () => {
  const f = fixture();
  const aliasBrowser = f.browser(alias);
  await aliasBrowser.session();
  const canonical = await aliasBrowser.start("alice", crypto.randomUUID());
  expect(canonical.authorization.href).toBe(`${origin}/#/upcoming`);
  expect(
    await db.prepare("SELECT count(*) AS count FROM listener_auth_attempts").first("count"),
  ).toBe(0);

  const browser = f.browser();
  await browser.session();
  const flow = await browser.start("alice");
  f.audience("https://listener-issuer.test/other-resource");
  const result = await browser.call(flow.path);
  expect(result.status).toBe(403);
  expect(await result.json()).toEqual({ kind: "permission_required" });
  expect((await browser.session()).connected).toBe(false);
  expect((await browser.call(flow.path)).status).toBe(401);
});

it("deduplicates concurrent commands and replays the stored outbound payload after losing the local receipt", async () => {
  const f = fixture();
  const browser = await f.connect("alice");
  const input = intent(10_000);
  const held = f.holdCommand();
  await db
    .prepare(`
    CREATE TRIGGER fixture_receipt_failure BEFORE UPDATE OF outcome ON listener_reminder_requests
    BEGIN SELECT RAISE(ABORT, 'fixture failed local receipt'); END
  `)
    .run();
  const first = browser.call(reminders, input);
  try {
    await held.entered;
    const duplicate = await browser.call(reminders, input);
    expect(await duplicate.json()).toEqual({ kind: "outcome_unknown", requestId: input.requestId });
    const stored = JSON.stringify(
      await db.prepare("SELECT * FROM listener_reminder_requests").all(),
    );
    expect(stored).not.toContain(input.notes);
    expect(stored).not.toContain(musicUrl);
    expect(stored).not.toContain(input.reminderDate);
  } finally {
    held.proceed();
  }
  expect(await (await first).json()).toEqual({
    kind: "outcome_unknown",
    requestId: input.requestId,
  });
  expect(f.commands).toHaveLength(1);
  expect(f.receipts.size).toBe(1);
  await db.prepare("DROP TRIGGER fixture_receipt_failure").run();
  f.advance(16_000);
  f.changeEligibility("verify_email");
  f.title("This title must not reach a recovering command");
  const recovered = await browser.call(reminders, input);
  const receipt = Schema.decodeUnknownSync(CommandReceipt)(await recovered.json());
  expect(receipt).toEqual({
    requestId: input.requestId,
    reminderId: [...f.receipts.values()][0]?.reminderId,
  });
  expect(f.commands[0]).toEqual(f.commands[1]);
  expect(f.receipts.size).toBe(1);
  expect(f.metadataReads()).toBe(1);
  expect(await (await browser.call(reminders, input)).json()).toEqual(receipt);
  expect(await (await browser.call(requestStatus(input.requestId))).json()).toEqual(receipt);
  expect(await (await browser.call(reminders, { ...input, notes: "Different" })).json()).toEqual({
    kind: "stale_revision",
  });
  expect(f.commands).toHaveLength(2);
  f.revoke("alice");
  expect(await (await browser.call(requestStatus(input.requestId))).json()).toEqual({
    kind: "connect_required",
  });
  expect((await browser.session()).connected).toBe(false);
});

it("bounds uncertain replays and scopes reads, receipt access, and revision actions to the live owner", async () => {
  const f = fixture();
  const alice = await f.connect("alice");
  const bob = await f.connect("bob");
  const input = intent();
  f.dropReply();
  expect(await (await alice.call(reminders, input)).json()).toEqual({
    kind: "outcome_unknown",
    requestId: input.requestId,
  });
  expect(await (await bob.call(requestStatus(input.requestId))).json()).toEqual({
    kind: "not_found",
  });
  expect(
    await (await bob.call(`${reminders}?view=cancelled&limit=2&cursor=fixture`)).json(),
  ).toEqual({
    reminders: [],
    deliveryEligibility: "allowed",
    nextCursor: null,
  });
  expect(f.pages[0]).toEqual({
    owner: "bob",
    input: { view: "cancelled", limit: 2, cursor: "fixture" },
  });
  expect((await bob.call(`${reminders}?limit=500`)).status).toBe(400);
  const reminderId = [...f.receipts.values()][0]?.reminderId;
  const reschedule = await alice.call(`${reminders}/${reminderId}/reschedule`, {
    requestId: crypto.randomUUID(),
    expectedRevision: 1,
    reminderDate: intent().reminderDate,
  });
  expect(await reschedule.json()).toEqual({ kind: "stale_revision" });
  const cancel = await alice.call(`${reminders}/${reminderId}/cancel`, {
    requestId: crypto.randomUUID(),
    expectedRevision: 2,
  });
  expect(await cancel.json()).toEqual({ kind: "delivery_started" });
  expect(f.commands.at(-1)).toMatchObject({ input: { reminderId, expectedRevision: 2 } });
  f.advance(86_400_000);
  expect(await (await alice.call(reminders, input)).json()).toEqual({ kind: "expired_request" });
  expect(f.commands).toHaveLength(3);
  f.revoke("alice");
  expect(await (await alice.call(requestStatus(input.requestId))).json()).toEqual({
    kind: "connect_required",
  });
  expect((await alice.session()).connected).toBe(false);
  expect(f.receipts.size).toBe(1);
});

it("gives refresh one durable owner and persists the rotating grant after success", async () => {
  const f = fixture();
  const browser = await f.connect("alice");
  f.advance(901_000);
  const held = f.holdRefresh();
  const first = browser.call(reminders);
  try {
    await held.entered;
    expect(await (await browser.call(reminders)).json()).toEqual({ kind: "unavailable" });
    expect(f.refreshes()).toBe(1);
  } finally {
    held.proceed();
  }
  expect((await first).status).toBe(200);
  expect((await browser.call(reminders)).status).toBe(200);
  expect(f.refreshes()).toBe(1);
});

it("does not take over an expired refresh or let a late response restore a disconnected account", async () => {
  const f = fixture();
  const browser = await f.connect("alice");
  const oldCookie = browser.cookie();
  f.advance(901_000);
  const held = f.holdRefresh();
  const first = browser.call(reminders);
  try {
    await held.entered;
    f.advance(16_000);
    expect(await (await browser.call(reminders)).json()).toEqual({ kind: "connect_required" });
    expect(f.refreshes()).toBe(1);
    const disconnected = await browser.call("/api/auth/gbfm/disconnect", {});
    expect(await disconnected.json()).toMatchObject({ connected: false, draftId: null });
    await browser.session();
    const flow = await browser.start("bob");
    expect((await browser.call(flow.path)).status).toBe(303);
    await browser.session();
  } finally {
    held.proceed();
  }
  expect(await (await first).json()).toEqual({ kind: "connect_required" });
  expect(await (await browser.call(reminders, undefined, { cookie: oldCookie })).json()).toEqual({
    kind: "connect_required",
  });
  expect((await browser.call(reminders)).status).toBe(200);
  expect(f.pages).toEqual([{ owner: "bob", input: { view: "upcoming", limit: 20 } }]);
  expect(f.refreshes()).toBe(1);
});

it("requires a new connection when a rotating refresh response is lost", async () => {
  const f = fixture();
  const browser = await f.connect("alice");
  f.advance(901_000);
  f.dropRefreshReply();
  expect(await (await browser.call(reminders)).json()).toEqual({ kind: "connect_required" });
  expect(await (await browser.call(reminders)).json()).toEqual({ kind: "connect_required" });
  expect((await browser.session()).connected).toBe(false);
  expect(f.refreshes()).toBe(1);
  expect(f.pages).toHaveLength(0);
});

it("limits guest metadata requests with a persisted window and rejects an oversized command body", async () => {
  const f = fixture();
  const guest = f.browser();
  await guest.session();
  for (let i = 0; i < 20; i++) {
    const response = await guest.call("/api/listener/music-target", {
      url: "https://unsupported.test/entity",
    });
    expect(response.status).toBe(400);
  }
  const limited = await guest.call("/api/listener/music-target", { url: musicUrl });
  expect(limited.status).toBe(429);
  expect(limited.headers.get("Retry-After")).toBe("60");
  expect(await limited.json()).toEqual({ kind: "rate_limited", retryAfterSeconds: 60 });
  expect(f.metadataReads()).toBe(0);
  f.advance(60_000);
  const reset = await guest.call("/api/listener/music-target", { url: musicUrl });
  expect(reset.status).toBe(200);
  expect(f.metadataReads()).toBe(1);

  const visitor = await f.connect("alice");
  const oversized = await visitor.call(reminders, {
    ...intent(120_000),
    notes: "a".repeat(12_288),
  });
  expect(oversized.status).toBe(400);
  expect(f.commands).toHaveLength(0);
});
