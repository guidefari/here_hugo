import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Schema } from "effect";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import { readListeningArchive } from "../../../packages/spotify-api/listening-archive-d1";
import { atlasYears, countsAsPlay, liveFrom } from "../shared/atlas";
import type { Atlas } from "../shared/atlas";
import { HistoryQueryResponse } from "../shared/history-query";
import type { HistoryEvent, HistoryRank } from "../shared/history-query";
import { readAtlas, visibleAtlas } from "./atlas";
import { monthStarts } from "./history-summary";
import { listeningVisibility } from "./listening-visibility";
import type { Store } from "./poll";
import { leadCredit, readCommaNames } from "../../../packages/spotify-api/comma-artists";

const eventPageSize = 50;
const rankPageSize = 50;
const validFlags = new Set([0, 1, 2, 4]);
const validGroups = new Set(["Artists", "Albums", "Tracks"]);

const startsCache = new Map<string, ReadonlyArray<{ at: number; key: number }>>();
function cachedMonthStarts(zone: string, first: number, last: number) {
  const key = `${zone}:${first}:${last}`;
  const existing = startsCache.get(key);
  if (existing) {
    return existing;
  }
  const computed = monthStarts(zone, first, last);
  if (startsCache.size > 32) {
    startsCache.clear();
  }
  startsCache.set(key, computed);
  return computed;
}

const validZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return zone.length <= 64;
  } catch {
    return false;
  }
};

export interface HistoryQueryInput {
  readonly zone: string;
  readonly period: number;
  readonly query: string;
  readonly flag: number;
  readonly hours: boolean;
  readonly group: "Artists" | "Albums" | "Tracks";
  readonly offset: number;
  readonly rankOffset: number;
  readonly eventsOnly?: boolean;
  readonly ranksOnly?: boolean;
}

export function queryAtlases(
  atlases: ReadonlyArray<Atlas>,
  starts: ReadonlyArray<{ at: number; key: number }>,
  input: HistoryQueryInput,
  commaNames: ReadonlyArray<string> = [],
): HistoryQueryResponse {
  const search = input.query.trim().toLowerCase();
  const months = new Map<number, number>();
  const ranksMap = new Map<string, number>();
  const targets = new Map<string, string | null>();
  const credits = new Map<string, HistoryEvent["track"]>();
  const artists = new Set<string>();
  const matched: Array<{
    at: number;
    ms: number | null;
    flags: number;
    track: Atlas["tracks"][number];
  }> = [];
  let plays = 0;
  let listed = 0;
  let totalMs = 0;
  let measured = 0;
  let skips = 0;

  const monthOf = (at: number) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if ((starts[middle]?.at ?? Infinity) <= at) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return starts[low]?.key ?? 0;
  };

  for (const atlas of atlases) {
    const trackMatches = search
      ? atlas.tracks.map(([, title, artist, album]) =>
          `${title} ${artist} ${album}`.toLowerCase().includes(search),
        )
      : null;

    for (const [at, id, ms, flags] of atlas.rows) {
      if (input.flag && !(flags & input.flag)) {
        continue;
      }
      if (trackMatches && !trackMatches[id]) {
        continue;
      }
      const track = atlas.tracks[id];
      if (!track) {
        continue;
      }
      const month = monthOf(at);
      const year = Math.floor(month / 100);
      const counted = countsAsPlay(ms) ? 1 : 0;
      const value = input.hours ? (ms ?? 0) : counted;
      if (!input.eventsOnly && !input.ranksOnly) {
        months.set(month, (months.get(month) ?? 0) + value);
        months.set(year, (months.get(year) ?? 0) + value);
      }
      if (input.period && input.period !== month && input.period !== year) {
        continue;
      }
      listed += 1;
      plays += counted;
      if (ms !== null) {
        totalMs += ms;
        measured += 1;
      }
      skips += flags & 1;
      const [uri, title, artist, album] = track;
      if (!input.eventsOnly) {
        const credited =
          at >= liveFrom && uri.startsWith("spotify:track:")
            ? leadCredit(artist, commaNames)
            : artist;
        if (counted) {
          artists.add(credited);
        }
        if (value) {
          let key = credited;
          if (input.group === "Albums") {
            key = `${album || "Unknown album"} · ${artist}`;
          } else if (input.group === "Tracks") {
            key = `${title} · ${artist}`;
            targets.set(key, targets.has(key) && targets.get(key) !== uri ? null : uri);
          }
          ranksMap.set(key, (ranksMap.get(key) ?? 0) + value);
          if (!credits.get(key)?.uri.startsWith("lastfm:")) {
            const byline = input.group === "Artists" ? credited : artist;
            credits.set(key, { uri, title, artist: byline, album });
          }
        }
      }
      if (!input.ranksOnly) {
        matched.push({ at, ms, flags, track });
      }
    }
  }

  let ranks: Array<HistoryRank> = [];
  let totalRanks = 0;
  let nextRankOffset: number | null = null;
  if (!input.eventsOnly) {
    const sortedRanks = [...ranksMap].sort((a, b) => b[1] - a[1]);
    totalRanks = sortedRanks.length;
    const rankEnd = Math.min(input.rankOffset + rankPageSize, totalRanks);
    ranks = sortedRanks.slice(input.rankOffset, rankEnd).flatMap(([key, value]) => {
      const credit = credits.get(key);
      if (!credit) {
        return [];
      }
      return [{ key, value, target: targets.get(key) ?? null, credit }];
    });
    nextRankOffset = rankEnd < totalRanks ? rankEnd : null;
  }

  let events: Array<HistoryEvent> = [];
  let nextOffset: number | null = null;
  if (!input.ranksOnly) {
    matched.sort((a, b) => b.at - a.at);
    const eventEnd = Math.min(input.offset + eventPageSize, matched.length);
    events = matched.slice(input.offset, eventEnd).map(({ at, ms, flags, track }) => ({
      at,
      ms,
      flags,
      track: { uri: track[0], title: track[1], artist: track[2], album: track[3] },
    }));
    nextOffset = eventEnd < matched.length ? eventEnd : null;
  }

  return HistoryQueryResponse.make({
    months: [...months],
    plays,
    ms: totalMs,
    measured,
    skips,
    artists: artists.size,
    ranks,
    totalRanks,
    nextRankOffset,
    events,
    totalEvents: listed,
    nextOffset,
  });
}

async function readLiveAtlas(
  db: D1Database | undefined,
  hidden: typeof ListeningVisibility.Type,
): Promise<Atlas | null> {
  if (!db) {
    return null;
  }
  const tracks: Array<Atlas["tracks"][number]> = [];
  const rows: Array<Atlas["rows"][number]> = [];
  const trackIndex = new Map<string, number>();
  let cursor = null;
  const now = Date.now();
  for (let pages = 0; pages < 10; pages++) {
    const page = await Effect.runPromise(
      readListeningArchive(db, { cursor, hidden, now, since: liveFrom, limit: 1000 }),
    );
    for (const play of page.recent) {
      const key = `${play.uri}\u0000${play.title}\u0000${play.artist}\u0000${play.album}`;
      let id = trackIndex.get(key);
      if (id === undefined) {
        id = tracks.length;
        trackIndex.set(key, id);
        tracks.push([play.uri, play.title, play.artist, play.album]);
      }
      rows.push([play.playedAt, id, null, 0]);
    }
    if (!page.nextCursor) {
      break;
    }
    cursor = Schema.decodeUnknownSync(
      Schema.fromJsonString(
        Schema.Struct({ at: Schema.Int, uri: Schema.String, until: Schema.Int }),
      ),
    )(page.nextCursor);
  }
  return { tracks, rows };
}

export async function historyQuery(request: Request, store: Store, db?: D1Database) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  }
  const params = new URL(request.url).searchParams;
  const zone = params.get("zone") ?? "UTC";
  const period = Number(params.get("period") ?? "0");
  const query = (params.get("q") ?? "").slice(0, 120);
  const flag = Number(params.get("flag") ?? "0");
  const hours = params.get("measure") !== "Plays";
  const rawGroup = params.get("breakdown") ?? "Artists";
  const offset = Number(params.get("offset") ?? "0");
  const rankOffset = Number(params.get("rankOffset") ?? "0");
  const slice = params.get("slice");

  if (
    !validZone(zone) ||
    !Number.isSafeInteger(period) ||
    period < 0 ||
    !validFlags.has(flag) ||
    !validGroups.has(rawGroup) ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isSafeInteger(rankOffset) ||
    rankOffset < 0 ||
    (slice !== null && slice !== "events" && slice !== "ranks")
  ) {
    return new Response(null, { status: 400, headers });
  }
  const group: HistoryQueryInput["group"] =
    rawGroup === "Albums" ? "Albums" : rawGroup === "Tracks" ? "Tracks" : "Artists";

  try {
    const targetYear = period > 9999 ? Math.floor(period / 100) : period;
    const yearsToLoad =
      slice !== null && targetYear > 0
        ? atlasYears.filter((year) => Math.abs(Number(year) - targetYear) <= 1)
        : atlasYears;
    const needLive = slice === null || targetYear === 0 || targetYear >= 2026;
    const hidden = await Effect.runPromise(listeningVisibility(store));
    const commaNames = await Effect.runPromise(readCommaNames(store));
    const [live, ...loaded] = await Promise.all([
      needLive ? readLiveAtlas(db, hidden).catch(() => null) : Promise.resolve(null),
      ...yearsToLoad.map((year) => readAtlas(store, year)),
    ]);
    if (loaded.some((atlas) => atlas === null)) {
      return new Response(null, { status: 503, headers });
    }
    const visible = loaded.flatMap((atlas) => (atlas ? [visibleAtlas(atlas, hidden)] : []));
    if (live && live.rows.length > 0) {
      visible.push(live);
    }
    const lastYear = Math.max(Number(atlasYears.at(-1)), new Date().getUTCFullYear());
    const starts = cachedMonthStarts(zone, Number(atlasYears[0]), lastYear);
    const result = queryAtlases(
      visible,
      starts,
      {
        zone,
        period,
        query,
        flag,
        hours,
        group,
        offset,
        rankOffset,
        eventsOnly: slice === "events",
        ranksOnly: slice === "ranks",
      },
      commaNames,
    );
    return Response.json(result, { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
