import { readFile } from "node:fs/promises";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { Miniflare } from "miniflare";
import { afterAll, beforeEach, expect, it } from "vitest";
import { bandcamp } from "./bandcamp";
import { listeningArchive } from "./listening-archive";
import { listeningEntities } from "./listening-entities";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "bandcamp",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: { "index.js": { type: "esm", contents: "export default {}" } },
        },
        env: { HISTORY: { type: "d1", id: "bandcamp-test" } },
      },
    },
  ],
});
afterAll(() => runtime.dispose());
const db = await runtime.getD1Database("HISTORY");
for (const migration of [
  "20261218053551_calm_dark_beast",
  "20261227132905_play_duration",
  "20261222112746_bandcamp_plays",
]) {
  const sql = await readFile(
    new URL(
      `../../../packages/spotify-api/history-migrations/${migration}/migration.sql`,
      import.meta.url,
    ),
    "utf8",
  );
  for (const statement of sql.split("--> statement-breakpoint")) {
    await db.prepare(statement).run();
  }
}
await db.prepare("INSERT INTO history_sync(source,account_id) VALUES('spotify','owner')").run();
beforeEach(() => db.exec("DELETE FROM bandcamp_plays; DELETE FROM listening_plays;"));

const issuer = "https://team.cloudflareaccess.com";
const audience = "a".repeat(64);
const pair = await generateKeyPair("RS256");
const stranger = await generateKeyPair("RS256");
const keys = createLocalJWKSet({
  keys: [{ ...(await exportJWK(pair.publicKey)), alg: "RS256" }],
});
const sign = (
  claims: { audience?: string; issuer?: string; email?: string | null; expires?: string } = {},
  key = pair.privateKey,
) =>
  new SignJWT(claims.email === null ? {} : { email: claims.email ?? "owner@example.com" })
    .setProtectedHeader({ alg: "RS256" })
    .setSubject("owner")
    .setIssuer(claims.issuer ?? issuer)
    .setAudience(claims.audience ?? audience)
    .setIssuedAt()
    .setExpirationTime(claims.expires ?? "5m")
    .sign(key);
const token = await sign();

const offline = () => Promise.reject(new TypeError("network"));

const now = Date.UTC(2026, 11, 22, 12);
const play = {
  trackId: "3899650420",
  title: "The Shape You're In",
  artist: "Art Feynman",
  album: "The Shape You're In",
  url: "https://artfeynman.bandcamp.com/track/the-shape-youre-in",
  artId: "2393029293",
  durationMs: 396_656,
  startedAt: now - 600_000,
  listenedMs: 200_000,
};
const env = { HISTORY: db, BANDCAMP_ACCESS_ISSUER: issuer, BANDCAMP_ACCESS_AUDIENCE: audience };
const send = (body: Record<string, string | number> | string, assertion: string | null = token) =>
  bandcamp(
    new Request("https://music.guidefari.com/api/bandcamp/plays", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: assertion ? { "Cf-Access-Jwt-Assertion": assertion } : {},
    }),
    env,
    now,
    keys,
  );
const stored = async (table: "bandcamp_plays" | "listening_plays") =>
  (await db.prepare(`SELECT * FROM ${table}`).all()).results;

it("counts a play once and keeps the longest listening time when it is sent again", async () => {
  expect((await send(play)).status).toBe(200);
  expect((await send({ ...play, listenedMs: 350_000 })).status).toBe(200);
  expect((await send({ ...play, listenedMs: 210_000 })).status).toBe(200);
  expect(await stored("bandcamp_plays")).toMatchObject([
    { account_id: "owner", listened_ms: 350_000 },
  ]);
  expect(await stored("listening_plays")).toMatchObject([
    { uri: "bandcamp:track:3899650420", played_at: play.startedAt, title: play.title },
  ]);
});

it("counts a repeat of the same track as another play", async () => {
  await send(play);
  await send({ ...play, startedAt: play.startedAt + 390_000, listenedMs: 200_000 });
  expect(await stored("listening_plays")).toHaveLength(2);
});

it.each([
  ["too short", { ...play, listenedMs: 198_000 }],
  ["a clip", { ...play, durationMs: 30_000, listenedMs: 30_000 }],
  ["more listening than time has passed", { ...play, startedAt: now - 1000 }],
  ["a link that is not a release", { ...play, url: "https://bandcamp.com/guidefari" }],
  ["a link with a query", { ...play, url: `${play.url}?from=feed` }],
  ["an insecure link", { ...play, url: play.url.replace("https", "http") }],
  ["an unknown field", { ...play, cookies: "secret" }],
  ["a bad track", { ...play, trackId: "1; drop" }],
  ["text", "not json"],
  ["an oversized body", { ...play, title: "x".repeat(9000) }],
])("rejects %s without storing it", async (_, body) => {
  expect((await send(body)).status).toBe(422);
  expect(await stored("bandcamp_plays")).toEqual([]);
  expect(await stored("listening_plays")).toEqual([]);
});

it("lets only the signed-in owner of this application through", async () => {
  const attempts = [
    null,
    "forged",
    await sign({}, stranger.privateKey),
    await sign({ audience: "b".repeat(64) }),
    await sign({ issuer: "https://other.cloudflareaccess.com" }),
    await sign({ email: null }),
    await sign({ expires: "-5m" }),
  ];
  for (const assertion of attempts) {
    expect((await send(play, assertion)).status).toBe(401);
  }
  expect(await stored("listening_plays")).toEqual([]);
});

it("stays closed until Access is configured", async () => {
  const request = new Request("https://music.guidefari.com/api/bandcamp", {
    headers: { "Cf-Access-Jwt-Assertion": token },
  });
  const settings = { ...env, BANDCAMP_ACCESS_ISSUER: "", BANDCAMP_ACCESS_AUDIENCE: "" };
  expect((await bandcamp(request, settings, now, keys)).status).toBe(503);
  expect((await bandcamp(request, env, now, keys)).status).toBe(200);
});

it("asks for a retry, not a new sign-in, when Cloudflare's keys can't be fetched", async () => {
  const request = new Request("https://music.guidefari.com/api/bandcamp", {
    headers: { "Cf-Access-Jwt-Assertion": token },
  });
  expect((await bandcamp(request, env, now, offline)).status).toBe(503);
});

it("keeps the label a counted play names, even though the play still counts without it", async () => {
  const saved: Array<string> = [];
  const send = (put: () => Promise<void>) =>
    bandcamp(
      new Request("https://music.guidefari.com/api/bandcamp/plays", {
        method: "POST",
        body: JSON.stringify({ ...play, label: { id: "4238698608", name: "Western Vinyl" } }),
        headers: { "Cf-Access-Jwt-Assertion": token },
      }),
      {
        ...env,
        CURRENT: {
          get: async () => null,
          put: async (_key: string, value: string) => {
            await put();
            saved.push(value);
          },
        },
      },
      now,
      keys,
    );
  expect((await send(() => Promise.reject(new Error("offline")))).status).toBe(200);
  expect(saved).toEqual([]);
  expect((await send(async () => undefined)).status).toBe(200);
  expect(saved.join()).toContain('"label":"Western Vinyl"');
});

it("takes what is playing from the owner only, and rejects anything unexpected", async () => {
  const puts: Array<string> = [];
  const CURRENT = {
    get: async () => null,
    put: async (key: string) => {
      puts.push(key);
    },
  };
  const { startedAt, listenedMs: _, ...track } = play;
  const announce = (body: string, assertion = token) =>
    bandcamp(
      new Request("https://music.guidefari.com/api/bandcamp/now-playing", {
        method: "POST",
        body,
        headers: { "Cf-Access-Jwt-Assertion": assertion },
      }),
      { ...env, CURRENT },
      now,
      keys,
    );
  const playing = { state: "playing", since: startedAt, track };
  expect((await announce(JSON.stringify(playing), "forged")).status).toBe(401);
  expect((await announce(JSON.stringify({ ...playing, since: now + 120_000 }))).status).toBe(422);
  expect((await announce(JSON.stringify({ ...playing, cookies: "secret" }))).status).toBe(422);
  expect((await announce(JSON.stringify({ state: "paused" }))).status).toBe(422);
  expect(puts).toEqual([]);
  expect((await announce(JSON.stringify(playing))).status).toBe(200);
  expect((await announce(JSON.stringify({ state: "stopped" }))).status).toBe(200);
  expect(puts).toEqual(["playback:bandcamp", "playback:bandcamp"]);
  expect(await stored("listening_plays")).toEqual([]);
});

const store = { get: async () => null, put: async () => {} };

it("shows the Bandcamp link and cover in Just played and in the charts", async () => {
  await send(play);
  const links = {
    uri: "bandcamp:track:3899650420",
    url: play.url,
  };
  const artwork = { [links.uri]: "https://f4.bcbits.com/img/a2393029293_2.jpg" };
  const archive = await listeningArchive(
    new Request("https://music.guidefari.com/api/listening/archive"),
    db,
    store,
    now,
  );
  expect(await archive.json()).toMatchObject({ recent: [links], artwork });
  const chart = await listeningEntities(
    new Request("https://music.guidefari.com/api/listening/entities?kind=tracks&month=2026-12"),
    db,
    store,
    now,
  );
  expect(await chart.json()).toMatchObject({ items: [{ ...links, plays: 1 }], artwork });
});
