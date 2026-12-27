import { readFile } from "node:fs/promises";
import { Effect, Schema } from "effect";
import { Miniflare } from "miniflare";
import { afterAll, beforeEach, expect, it } from "vitest";
import {
  ForgottenPage,
  forgottenPicks,
  listeningLink,
  visibleListening,
} from "../../../packages/spotify-api/listening";
import { readPlayedAlbums } from "../../../packages/spotify-api/played-albums-d1";
import { findForgottenAlbums, forgottenAlbums } from "./forgotten";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "forgotten",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: { "index.js": { type: "esm", contents: "export default {}" } },
        },
        env: { HISTORY: { type: "d1", id: "forgotten-test" } },
      },
    },
  ],
});
afterAll(() => runtime.dispose());
const db = await runtime.getD1Database("HISTORY");
const sql = await readFile(
  new URL(
    "../../../packages/spotify-api/history-migrations/20261218053551_calm_dark_beast/migration.sql",
    import.meta.url,
  ),
  "utf8",
);
for (const statement of sql.split("--> statement-breakpoint").filter((part) => part.trim())) {
  await db.prepare(statement).run();
}
await db
  .prepare(
    await readFile(
      new URL(
        "../../../packages/spotify-api/history-migrations/20261227132905_play_duration/migration.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  )
  .run();
await db.prepare("INSERT INTO history_sync(source,account_id) VALUES('spotify','owner')").run();
beforeEach(() => db.prepare("DELETE FROM listening_plays").run());

const now = Date.UTC(2026, 11, 22, 12);
const day = 86_400_000;
const uri = (song: string) => `spotify:track:${song.padStart(22, "0")}`;

async function seed(
  album: string,
  options: { plays?: number; songs?: number; ago?: number; account?: string; artist?: string } = {},
) {
  const { plays = 32, songs = 4, ago = 400, account = "owner", artist = "Artist" } = options;
  await db.batch(
    Array.from({ length: plays }, (_, index) =>
      db
        .prepare(
          "INSERT INTO listening_plays(account_id,played_at,uri,title,artist,album,collected_at) VALUES(?,?,?,'Song',?,?,?)",
        )
        .bind(
          account,
          now - ago * day - Math.floor(index / 8) * 3_600_000 - index * 60_000,
          uri(`${album.replaceAll(/\W/g, "")}${index % songs}`),
          index % 4 ? artist : `${artist}, Guest`,
          album,
          now,
        ),
    ),
  );
}

function store() {
  const values = new Map<string, string>();
  return {
    values,
    get: async (key: string) => values.get(key) ?? null,
    put: async (key: string, value: string) => {
      values.set(key, value);
    },
  };
}
const request = new Request("https://music.example/api/listening/forgotten");
async function read(current: ReturnType<typeof store>, at = now) {
  const response = await forgottenAlbums(request, current, at);
  expect(response.status).toBe(200);
  return Schema.decodeUnknownSync(ForgottenPage)(await response.json()).albums;
}

it("finds albums played often and then left alone", async () => {
  await seed("Loved");
  await seed("Recent", { ago: 30 });
  await seed("Barely", { plays: 12 });
  await seed("One song", { songs: 1 });
  await seed("Unknown album");
  await seed("Theirs", { account: "someone-else" });
  const current = store();
  expect(await read(current)).toEqual([]);
  await findForgottenAlbums(current, db, now);
  expect(await read(current)).toEqual([
    {
      title: "Loved",
      detail: "Artist",
      uri: null,
      sample: uri("Loved0"),
      plays: 32,
      listens: 4,
      last: now - 400 * day,
    },
  ]);
  expect(
    (await Effect.runPromise(readPlayedAlbums(db, 20))).map(listeningLink).filter(Boolean),
  ).toHaveLength(4);
});

it("looks again once a day and drops albums hidden since", async () => {
  await seed("Loved");
  const current = store();
  await findForgottenAlbums(current, db, now);
  await seed("Also loved");
  await findForgottenAlbums(current, db, now + day / 2);
  expect(await read(current)).toHaveLength(1);
  await findForgottenAlbums(current, db, now + day);
  expect(await read(current)).toHaveLength(2);
  for (const hidden of [
    { ...visibleListening, artists: ["Artist"] },
    { ...visibleListening, albums: [{ artist: "Artist", album: "Loved" }] },
  ]) {
    current.values.set("listening:hidden", JSON.stringify(hidden));
    expect((await read(current)).map(({ title }) => title)).not.toContain("Loved");
  }
  current.values.set("listening:hidden", "broken");
  expect((await forgottenAlbums(request, current, now)).status).toBe(503);
});

it("keeps one choice through the day and changes it the next", async () => {
  const current = store();
  const albums = Array.from({ length: 60 }, (_, index) => ({
    title: `Album ${index}`,
    detail: "Artist",
    uri: null,
    sample: uri(String(index)),
    plays: 60 - index,
    last: now - 400 * day,
  }));
  current.values.set("listening:forgotten:v1", JSON.stringify({ computed: now, albums }));
  const today = await read(current);
  expect(today).toHaveLength(forgottenPicks);
  expect(await read(current, now + 3_600_000)).toEqual(today);
  const all = await forgottenAlbums(new Request(`${request.url}?list=all`), current, now);
  const everything = Schema.decodeUnknownSync(ForgottenPage)(await all.json());
  expect(everything.albums).toHaveLength(60);
  expect(everything.albums.slice(0, forgottenPicks)).toEqual(today);
  expect(await read(current, now + day)).not.toEqual(today);
});
