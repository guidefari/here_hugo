import { Effect, Schema } from "effect";
import { atlasYears, countsAsPlay, liveFrom } from "../shared/atlas";
import type { Atlas } from "../shared/atlas";
import { HistorySummary } from "../shared/history-summary";
import { readAtlas, visibleAtlas } from "./atlas";
import { listeningVisibility } from "./listening-visibility";
import type { Store } from "./poll";

const offsetAt = (format: Intl.DateTimeFormat, at: number) => {
  let year = 0;
  let month = 0;
  let day = 0;
  let hour = 0;
  let minute = 0;
  let second = 0;
  for (const part of format.formatToParts(at)) {
    if (part.type === "year") {
      year = Number(part.value);
    } else if (part.type === "month") {
      month = Number(part.value);
    } else if (part.type === "day") {
      day = Number(part.value);
    } else if (part.type === "hour") {
      hour = Number(part.value) % 24;
    } else if (part.type === "minute") {
      minute = Number(part.value);
    } else if (part.type === "second") {
      second = Number(part.value);
    }
  }
  const local = Date.UTC(year, month - 1, day, hour, minute, second);
  return local - Math.floor(at / 1000) * 1000;
};

const monthStartsCache = new Map<string, ReadonlyArray<{ at: number; key: number }>>();

export function monthStarts(zone: string, first: number, last: number) {
  const cacheKey = `${zone}:${first}:${last}`;
  const cached = monthStartsCache.get(cacheKey);
  if (cached) {
    return cached;
  }
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  const starts: Array<{ at: number; key: number }> = [];
  for (let year = first; year <= last + 1; year++) {
    for (let month = 1; month <= 12; month++) {
      const wall = Date.UTC(year, month - 1, 1);
      const guess = wall - offsetAt(format, wall);
      starts.push({ at: wall - offsetAt(format, guess), key: year * 100 + month });
    }
  }
  if (monthStartsCache.size > 32) {
    monthStartsCache.clear();
  }
  monthStartsCache.set(cacheKey, starts);
  return starts;
}

export function summarizeAtlas(
  atlases: ReadonlyArray<Atlas>,
  starts: ReadonlyArray<{ at: number; key: number }>,
) {
  const months = new Map<number, [number, number]>();
  const artists = new Set<string>();
  let plays = 0;
  let ms = 0;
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
    for (const [at, id, duration, flags] of atlas.rows) {
      const track = atlas.tracks[id];
      if (!track) {
        continue;
      }
      const month = monthOf(at);
      const value = duration ?? 0;
      const counted = countsAsPlay(duration) ? 1 : 0;
      for (const key of [month, Math.floor(month / 100)]) {
        const row = months.get(key) ?? [0, 0];
        row[0] += counted;
        row[1] += value;
        months.set(key, row);
      }
      if (counted) {
        artists.add(track[2]);
      }
      plays += counted;
      ms += value;
      measured += duration === null ? 0 : 1;
      skips += flags & 1;
    }
  }
  return HistorySummary.make({
    through: liveFrom,
    months: [...months].map(([key, [count, total]]) => [key, count, total]),
    plays,
    ms,
    measured,
    skips,
    artists: artists.size,
  });
}

const validZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return zone.length <= 64;
  } catch {
    return false;
  }
};

const fingerprint = async (value: string) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))),
    (byte) => byte.toString(16).padStart(2, "0"),
  )
    .join("")
    .slice(0, 16);

export async function historySummary(request: Request, store: Store) {
  const headers = { "Cache-Control": "max-age=600", "X-Content-Type-Options": "nosniff" };
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  }
  const zone = new URL(request.url).searchParams.get("zone") ?? "UTC";
  if (!validZone(zone)) {
    return new Response(null, { status: 400, headers });
  }
  try {
    const hidden = await Effect.runPromise(listeningVisibility(store));
    const version = await fingerprint(JSON.stringify(hidden));
    const key = new Request(
      `https://history-summary.invalid/v2?zone=${encodeURIComponent(zone)}&hidden=${version}`,
    );
    const cache = typeof caches === "undefined" ? null : await caches.open("history-summary");
    const cached = await cache?.match(key);
    if (cached) {
      return new Response(cached.body, { headers });
    }
    const atlases = await Promise.all(atlasYears.map((year) => readAtlas(store, year)));
    if (atlases.some((atlas) => atlas === null)) {
      return new Response(null, { status: 503, headers });
    }
    const visible = atlases.flatMap((atlas) => (atlas ? [visibleAtlas(atlas, hidden)] : []));
    const starts = monthStarts(zone, Number(atlasYears[0]), Number(atlasYears.at(-1)));
    const body = JSON.stringify(Schema.encodeSync(HistorySummary)(summarizeAtlas(visible, starts)));
    await cache?.put(
      key,
      new Response(body, {
        headers: { "Content-Type": "application/json", "Cache-Control": "max-age=86400" },
      }),
    );
    return new Response(body, { headers: { ...headers, "Content-Type": "application/json" } });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
