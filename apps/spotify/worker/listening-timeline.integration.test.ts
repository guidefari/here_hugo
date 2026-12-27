import { readFile } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { afterAll, expect, it } from "vitest";
import { Schema } from "effect";
import { TimelinePage } from "../shared/timeline";
import { listeningTimeline } from "./listening-timeline";
import { localDay, parseRoute, timelineDay } from "../src/route";

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: "timeline",
        compatibilityDate: "2026-07-11",
        manifest: {
          mainModule: "index.js",
          modules: { "index.js": { type: "esm", contents: "export default {}" } },
        },
        env: { HISTORY: { type: "d1", id: "timeline-test" } },
      },
    },
  ],
});
afterAll(() => runtime.dispose());
const db = await runtime.getD1Database("HISTORY");
for (const migration of [
  "20261218053551_calm_dark_beast",
  "20261227132905_play_duration",
  "20261220011937_listening_observations",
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
const now = Date.UTC(2026, 11, 21);
const hidden = JSON.stringify({
  tracks: ["apple:song:8", "https://music.apple.com/za/song/9", "spotify:private"],
  artists: ["private"],
  albums: [{ artist: "Artist", album: "private" }],
});
const request = (query: string, policy = hidden, method = "GET") =>
  listeningTimeline(
    new Request(`https://example.org/api/listening/timeline?${query}`, { method }),
    db,
    { get: async () => policy, put: async () => {} },
    now,
  );
async function read(query: string) {
  const response = await request(query);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return Schema.decodeUnknownSync(TimelinePage)(await response.json());
}
const play = (at: number, uri: string, account = "owner") =>
  db
    .prepare(
      "INSERT INTO listening_plays(account_id,played_at,uri,title,artist,album,collected_at) VALUES(?,?,?,'Title','Artist','Album',?)",
    )
    .bind(account, at, uri, at)
    .run();
const song = (id: string, artist = "Artist", album = "Album") => ({
  id,
  title: id,
  artist,
  album,
  url: `https://music.apple.com/za/song/${id}`,
  artwork: null,
});
const observe = (
  at: number,
  reason: string,
  songs: Array<ReturnType<typeof song>>,
  added: number | null = null,
) =>
  db
    .prepare("INSERT INTO listening_observations VALUES('apple_music',?,?,?,?,?)")
    .bind(at, at + 10, reason, added, JSON.stringify(songs))
    .run();

it("publishes visible changes and intact repeated slots, never treating snapshots as plays", async () => {
  const t = Date.UTC(2026, 11, 18);
  await play(t, "lastfm:one");
  await play(t + 1, "spotify:track:a");
  await play(t + 2, "spotify:track:a");
  await play(t + 2, "spotify:private");
  await play(t + 2, "other", "another");
  await observe(t, "baseline", [song("1")]);
  await observe(t + 2, "advanced", [song("2"), song("8"), song("2"), song("1")], 3);
  await observe(t + 3, "uncertain", [
    song("4"),
    song("9"),
    song("5", "private"),
    song("6", "Artist", "private"),
  ]);
  await observe(t + 4, "gap", [song("7")]);
  await observe(t + 5, "advanced", [song("8"), song("7")], 1);
  const page = await read("day=2026-12-18&zone=UTC");
  expect(
    page.entries.map((e) =>
      e.kind === "play"
        ? e.uri
        : e.kind === "observation"
          ? [e.reason, ...e.songs.map((s) => s.id)]
          : [e.kind, e.uri],
    ),
  ).toEqual([
    ["gap", "7"],
    ["uncertain", "4"],
    "spotify:track:a",
    ["advanced", "2", "2"],
    "spotify:track:a",
    "lastfm:one",
    ["baseline", "1"],
  ]);
  expect(JSON.stringify(page)).not.toMatch(/private|owner|other|added_count/);
});

it("keeps the tie order and snapshot cutoff across pages, binding the cursor to a local day", async () => {
  const t = Date.UTC(2026, 11, 19);
  for (let i = 0; i < 31; i++) {
    await play(t, `lastfm:${String(i).padStart(2, "0")}`);
  }
  await observe(t, "baseline", [song("1")]);
  const query = "day=2026-12-19&zone=UTC";
  const first = await read(query);
  expect(first.entries.length).toBe(30);
  const cursor = `&cursor=${encodeURIComponent(first.nextCursor ?? "")}`;
  await play(t + 1, "new");
  const next = await read(query + cursor);
  expect(
    next.entries.map((e) =>
      e.kind === "play" ? e.uri : e.kind === "observation" ? e.reason : e.kind,
    ),
  ).toEqual(["lastfm:00", "baseline"]);
  expect(next.nextCursor).toBeNull();
  expect((await request(`day=2026-12-18&zone=UTC${cursor}`)).status).toBe(400);
});

it.each([
  ["2026-03-08", "2026-03-08T05:00Z", 23],
  ["2026-11-01", "2026-11-01T04:00Z", 25],
] as const)("uses both local midnights on %s", async (day, iso, hours) => {
  const start = Date.parse(iso),
    end = start + hours * 3_600_000;
  for (const t of [start - 1, start, end - 1, end]) {
    await play(t, "lastfm:dst");
  }
  const page = await read(`day=${day}&zone=America/New_York`);
  expect(page.entries.map((e) => e.kind === "play" && e.playedAt)).toEqual([end - 1, start]);
});

it("pages past hidden windows and resumes strictly below the last visible observation", async () => {
  const t = Date.UTC(2026, 11, 17);
  for (let i = 0; i < 32; i++) {
    await observe(t + i * 60_000, "advanced", [song(i === 30 ? "8" : "1")], 1);
  }
  const query = "day=2026-12-17&zone=UTC";
  const first = await read(query);
  expect(first.entries).toHaveLength(30);
  const next = await read(`${query}&cursor=${encodeURIComponent(first.nextCursor ?? "")}`);
  expect(next.entries).toMatchObject([{ kind: "observation", observedAt: t }]);
  expect(next.nextCursor).toBeNull();
});

it("rejects invalid inputs and fails closed when exclusions cannot be read", async () => {
  const query = "day=2026-12-18&zone=UTC";
  for (const bad of [
    "day=2026-02-30&zone=UTC",
    "day=2026-12-18&zone=bad",
    query + "&cursor=no",
    "day=2027-01-01&zone=UTC",
  ]) {
    expect((await request(bad)).status).toBe(400);
  }
  expect((await request(query, "bad")).status).toBe(503);
  expect((await request(query, hidden, "POST")).status).toBe(405);
  expect((await read("day=2026-12-10&zone=UTC")).coverageWarning).toBe(true);
});

it("surfaces Spotify heard spans only when the exact play is missing and respects exclusions", async () => {
  const t = Date.UTC(2026, 11, 16, 18, 0);
  const matchedUri = "spotify:track:1111111111111111111111";
  const missingUri = "spotify:track:2222222222222222222222";
  const hiddenUri = "spotify:private";
  await play(t + 120_000, matchedUri);
  for (const [at, uri, title, artist, album] of [
    [t, matchedUri, "Matched", "Artist", "Album"],
    [t + 1_200_000, missingUri, "Missed Play", "Backup Artist", "Backup Album"],
    [t + 1_500_000, hiddenUri, "Hidden Track", "Artist", "Album"],
    [t + 1_800_000, "spotify:track:3333333333333333333333", "Private Artist", "private", "Album"],
  ] as const) {
    await db
      .prepare("INSERT INTO listening_observations VALUES('spotify',?,?,'uncertain',NULL,?)")
      .bind(at, at + 60_000, JSON.stringify([{ uri, title, artist, album }]))
      .run();
  }
  const page = await read("day=2026-12-16&zone=UTC");
  expect(
    page.entries.map((entry) =>
      entry.kind === "play"
        ? ["play", entry.uri]
        : entry.kind === "heard"
          ? ["heard", entry.uri, entry.title]
          : ["observation"],
    ),
  ).toEqual([
    ["heard", missingUri, "Missed Play"],
    ["play", matchedUri],
  ]);
});

it("opens today locally and supports historical links", () => {
  const date = new Date(2026, 11, 20, 0, 15);
  expect(parseRoute("#/timeline", date).view).toBe("timeline");
  expect(timelineDay("#/timeline", date)).toBe(localDay(date));
  expect(timelineDay("#/timeline?day=2012-02-29", date)).toBe("2012-02-29");
  expect(timelineDay("#/timeline?day=2012-02-30", date)).toBe("2026-12-20");
});
