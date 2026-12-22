import { atlasYears, decodeAtlas } from "../../shared/atlas";
import type { Atlas } from "../../shared/atlas";

export function unpack(data: Atlas) {
  const tracks = data.tracks.map(([uri, title, artist, album]) => ({
    uri,
    title,
    artist,
    album,
    search: `${title} ${artist} ${album}`.toLowerCase(),
  }));
  return data.rows.map(([at, id, ms, flags]) => {
    const track = tracks[id];
    if (!track) {
      throw Error("Unknown track");
    }
    const date = new Date(at);
    return { track, at, ms, flags, month: date.getFullYear() * 100 + date.getMonth() + 1 };
  });
}
export type Play = ReturnType<typeof unpack>[number];

export async function loadHistory(
  parent: AbortSignal,
  progress: (complete: number, chunk: ReadonlyArray<Play>, year: string) => void,
) {
  const controller = new AbortController();
  const signal = AbortSignal.any([parent, controller.signal]);
  const years = [...atlasYears, "live"];
  let complete = 0;
  async function load() {
    while (years.length) {
      const year = years.pop();
      if (!year) {
        return;
      }
      const params = new URLSearchParams({ year });
      do {
        const response = await fetch(`/api/listening/history?${params}`, {
          signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
        });
        if (!response.ok) {
          throw Error("History unavailable");
        }
        const data = decodeAtlas(await response.json());
        const chunk = unpack(data);
        signal.throwIfAborted();
        progress(complete, chunk, year);
        if (!data.next) {
          break;
        }
        params.set("cursor", data.next);
      } while (!signal.aborted);
      signal.throwIfAborted();
      progress(++complete, [], year);
    }
  }
  try {
    await Promise.all([load(), load(), load()]);
  } finally {
    controller.abort();
  }
}

export function summarize(
  events: ReadonlyArray<Play>,
  query: string,
  flag: number,
  period: number,
  hours: boolean,
  group: string,
) {
  const months = new Map<number, number>();
  const ranks = new Map<string, number>();
  const targets = new Map<string, string | null>();
  const selected: Array<Play> = [];
  const credits = new Map<string, Play["track"]>();
  const artists = new Set<string>();
  let duration = 0,
    skips = 0,
    measured = 0;
  const search = query.trim().toLowerCase();
  for (const event of events) {
    const { track, ms, flags, month } = event;
    if (flag && !(flags & flag)) {
      continue;
    }
    if (search && !track.search.includes(search)) {
      continue;
    }
    const value = hours ? (ms ?? 0) : 1;
    const year = Math.floor(month / 100);
    for (const key of [month, year]) {
      months.set(key, (months.get(key) ?? 0) + value);
    }
    if (period && period !== month && period !== year) {
      continue;
    }
    selected.push(event);
    artists.add(track.artist);
    if (ms !== null) {
      duration += ms;
      measured++;
    }
    skips += flags & 1;
    if (!value) {
      continue;
    }
    let key = track.artist;
    if (group === "Albums") {
      key = `${track.album || "Unknown album"} · ${track.artist}`;
    }
    if (group === "Tracks") {
      key = `${track.title} · ${track.artist}`;
      targets.set(key, targets.has(key) && targets.get(key) !== track.uri ? null : track.uri);
    }
    ranks.set(key, (ranks.get(key) ?? 0) + value);
    if (!credits.get(key)?.uri.startsWith("lastfm:")) {
      credits.set(key, track);
    }
  }
  return {
    months,
    targets,
    credits,
    selected,
    artists: artists.size,
    measured,
    duration,
    skips,
    ranks: [...ranks].sort((a, b) => b[1] - a[1]),
  };
}
