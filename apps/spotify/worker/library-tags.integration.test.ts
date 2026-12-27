import { readFile } from "node:fs/promises";
import { Effect, Schema } from "effect";
import { Miniflare } from "miniflare";
import type { D1Database } from "@cloudflare/workers-types";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import {
  emptyTagSnapshot,
  libraryTagsKey,
  TagState,
} from "../../../packages/spotify-api/library-tags";
import { readTagOverrides, writeTagOverride } from "../../../packages/spotify-api/library-tags-d1";
import { tagLibraryItems } from "./library-tags";
import { ownerTagsResponse } from "./owner-tags";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "library-tag-test",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: { "index.js": { type: "esm", contents: "export default {fetch(){}}" } },
        },
        env: { HISTORY: { type: "d1", id: "library-tags" } },
      },
    },
  ],
});
const database = await runtime.getD1Database("HISTORY");
const issuer = "https://test.cloudflareaccess.com";
const audience = "b".repeat(64);
const { privateKey, publicKey } = await generateKeyPair("RS256");
const jwk = await exportJWK(publicKey);
const keys = createLocalJWKSet({ keys: [{ ...jwk, kid: "tag-test", alg: "RS256", use: "sig" }] });
const token = await new SignJWT({ email: "owner@example.com" })
  .setProtectedHeader({ alg: "RS256", kid: "tag-test" })
  .setIssuer(issuer)
  .setAudience(audience)
  .setSubject("owner")
  .setIssuedAt()
  .setExpirationTime("1h")
  .sign(privateKey);
const env = { HISTORY: database, OWNER_ACCESS_ISSUER: issuer, OWNER_ACCESS_AUDIENCE: audience };
const subject = {
  title: "Song",
  artist: "Artist",
  album: "Album",
  url: "https://example.com/song",
  savedAt: null,
};
const assignment = {
  broad: ["Electronic"],
  sounds: ["House"],
  basis: "artist-associated",
  sources: ["https://example.com/artist"],
};
const store = {
  get: async (key: string) =>
    key === libraryTagsKey
      ? JSON.stringify({ ...emptyTagSnapshot, subjects: { "artist:artist": assignment } })
      : null,
  put: async () => {
    throw new Error("Automatic metadata must not be overwritten");
  },
};
beforeAll(async () => {
  const sql = await readFile(
    new URL(
      "../../../packages/spotify-api/history-migrations/20261227082201_library_tag_overrides/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  await database.prepare(sql).run();
});
afterAll(() => runtime.dispose());
const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);
const parseState = Schema.decodeUnknownSync(TagState);

it("persists corrections, rejects stale revisions and restores automatic tags without touching the automatic snapshot", async () => {
  expect(
    await run(
      writeTagOverride(database, {
        key: subject.url,
        tags: { broad: ["Jazz"], sounds: ["Free jazz"] },
        revision: 0,
      }),
    ),
  ).toBe(1);
  const stale = await run(
    writeTagOverride(database, {
      key: subject.url,
      tags: { broad: [], sounds: [] },
      revision: 0,
    }).pipe(Effect.result),
  );
  expect(stale._tag).toBe("Failure");
  const saved = await run(
    tagLibraryItems([subject], { service: "bandcamp", kind: "track" }, store, database),
  );
  expect(saved[0]?.tags.assignment?.sounds).toEqual(["Free jazz"]);
  expect(saved[0]?.tags.overridden).toBe(true);
  await run(
    writeTagOverride(database, { key: subject.url, tags: { broad: [], sounds: [] }, revision: 1 }),
  );
  const suppressed = await run(
    tagLibraryItems([subject], { service: "bandcamp", kind: "track" }, store, database),
  );
  expect(suppressed[0]?.tags.assignment?.sounds).toEqual([]);
  expect(suppressed[0]?.tags.overridden).toBe(true);
  await run(writeTagOverride(database, { key: subject.url, tags: null, revision: 2 }));
  const restored = await run(
    tagLibraryItems([subject], { service: "bandcamp", kind: "track" }, store, database),
  );
  expect(restored[0]?.tags.assignment?.sounds).toEqual(["House"]);
  expect(restored[0]?.tags.revision).toBe(3);
  expect(restored[0]?.tags.overridden).toBe(false);
});

it("never inserts an absent target with a fabricated nonzero revision", async () => {
  const result = await run(
    writeTagOverride(database, { key: "missing", tags: null, revision: 19 }).pipe(Effect.result),
  );
  expect(result._tag).toBe("Failure");
  expect((await run(readTagOverrides(database, ["missing"]))).size).toBe(0);
});

const request = (
  options: { token?: string; origin?: string; control?: string; body?: unknown } = {},
) =>
  new Request("https://music.test/api/owner/tags", {
    method: "PUT",
    headers: {
      Origin: options.origin ?? "https://music.test",
      "X-Owner-Control": options.control ?? "1",
      "Cf-Access-Jwt-Assertion": options.token ?? token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(
      options.body ?? {
        key: "protected",
        revision: 0,
        tags: { broad: ["Jazz"], sounds: ["Free jazz"] },
      },
    ),
  });

it("protects mutations with Access, origin, custom header and strict input parsing", async () => {
  expect((await ownerTagsResponse(request({ token: "" }), env, keys)).status).toBe(401);
  expect(
    (await ownerTagsResponse(request({ origin: "https://evil.test" }), env, keys)).status,
  ).toBe(403);
  expect((await ownerTagsResponse(request({ control: "" }), env, keys)).status).toBe(403);
  expect(
    (
      await ownerTagsResponse(
        request({ body: { key: "protected", revision: 0, tags: null, typo: true } }),
        env,
        keys,
      )
    ).status,
  ).toBe(400);
  const response = await ownerTagsResponse(request(), env, keys);
  expect(response.status).toBe(200);
  expect(parseState(await response.json())).toMatchObject({
    revision: 1,
    overridden: true,
    assignment: { sounds: ["Free jazz"] },
  });
  expect((await ownerTagsResponse(request(), env, keys)).status).toBe(409);
});

it("reads one bounded override batch and uses an indexed key lookup", async () => {
  const plan = await database
    .prepare(
      "EXPLAIN QUERY PLAN SELECT * FROM library_tag_overrides WHERE subject_key IN (SELECT value FROM json_each(?))",
    )
    .bind(JSON.stringify(["protected", "missing"]))
    .all();
  expect(JSON.stringify(plan.results)).toMatch(/INDEX/);
  const items = Array.from({ length: 20 }, (_, i) => ({
    ...subject,
    url: `https://example.com/${i}`,
  }));
  const statements: Array<string> = [];
  const counted: D1Database = {
    prepare(query) {
      statements.push(query);
      return database.prepare(query);
    },
    batch: database.batch.bind(database),
    exec: database.exec.bind(database),
    withSession: database.withSession.bind(database),
    dump: database.dump.bind(database),
  };
  expect(
    await run(tagLibraryItems(items, { service: "spotify", kind: "track" }, store, counted)),
  ).toHaveLength(20);
  expect(statements).toHaveLength(1);
  statements.length = 0;
  await run(
    tagLibraryItems(items.slice(0, 1), { service: "spotify", kind: "track" }, store, counted),
  );
  expect(statements).toHaveLength(1);
});
