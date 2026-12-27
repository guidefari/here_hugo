import { DateTime, Effect, Option } from "effect";
import { atlasYears, countsAsPlay } from "../shared/atlas";
import type { Atlas } from "../shared/atlas";
import { OnThisDayPage } from "../shared/on-this-day";
import type { OnThisDayAlbum, OnThisDayYear } from "../shared/on-this-day";
import { shiftDay, validDay } from "../shared/timeline";
import { readAtlas, visibleAtlas } from "./atlas";
import { loadLikeAssociations, withAlbumRankRefs } from "./listening-refs";
import type { LikeAssociations } from "./listening-refs";
import { listeningVisibility } from "./listening-visibility";
import type { Store } from "./poll";

const albumsPerYear = 6;

const leadArtistOf = (artist: string) => {
  const comma = artist.indexOf(", ");
  return comma === -1 ? artist : artist.slice(0, comma);
};

function dayWindow(day: string, zone: string) {
  if (!validDay(day)) {
    return null;
  }
  const options = { timeZone: zone, adjustForTimeZone: true };
  const first = DateTime.makeZoned(day, options);
  const next = DateTime.makeZoned(shiftDay(day, 1), options);
  if (Option.isNone(first) || Option.isNone(next) || DateTime.formatIsoDate(first.value) !== day) {
    return null;
  }
  return {
    start: DateTime.toEpochMillis(first.value),
    end: DateTime.toEpochMillis(next.value),
  };
}

export function extractOnThisDayYear(
  year: number,
  monthDay: string,
  zone: string,
  atlas: Atlas,
  links: LikeAssociations | null,
): OnThisDayYear | null {
  const day = `${year}-${monthDay}`;
  const window = dayWindow(day, zone);
  if (!window) {
    return null;
  }
  let plays = 0;
  const groups = new Map<
    string,
    { title: string; detail: string; sample: string; plays: number }
  >();
  for (const [at, id, ms] of atlas.rows) {
    if (at < window.start || at >= window.end || !countsAsPlay(ms)) {
      continue;
    }
    const track = atlas.tracks[id];
    if (!track) {
      continue;
    }
    plays += 1;
    const [uri, , artist, album] = track;
    if (!album) {
      continue;
    }
    const lead = leadArtistOf(artist);
    const key = `${lead}\u0000${album}`;
    const existing = groups.get(key);
    if (existing) {
      existing.plays += 1;
      if (!existing.sample.startsWith("spotify:track:") && uri.startsWith("spotify:track:")) {
        existing.sample = uri;
      }
    } else {
      groups.set(key, { title: album, detail: lead, sample: uri, plays: 1 });
    }
  }
  if (plays === 0) {
    return null;
  }
  const ranked = [...groups.values()]
    .sort((a, b) => b.plays - a.plays || a.title.localeCompare(b.title))
    .slice(0, albumsPerYear);
  const albums: Array<OnThisDayAlbum> = withAlbumRankRefs(ranked, links).map((album) =>
    album.albumRef
      ? {
          title: album.title,
          detail: album.detail,
          sample: album.sample,
          plays: album.plays,
          albumRef: album.albumRef,
        }
      : {
          title: album.title,
          detail: album.detail,
          sample: album.sample,
          plays: album.plays,
        },
  );
  return { year, day, plays, albums };
}

export async function onThisDay(request: Request, store: Store, now: number) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  }
  const params = new URL(request.url).searchParams;
  const zone = params.get("zone") ?? "UTC";
  const currentIso = new Date(now).toISOString().slice(0, 10);
  const day = params.get("day") ?? currentIso;
  if (!validDay(day) || !zone || zone.length > 64 || !dayWindow(day, zone)) {
    return new Response(null, { status: 400, headers });
  }
  const currentYear = Number(day.slice(0, 4));
  const monthDay = day.slice(5);
  const pastYears = atlasYears.filter((year) => Number(year) < currentYear);

  try {
    const hidden = await Effect.runPromise(listeningVisibility(store));
    const [links, ...loaded] = await Promise.all([
      Effect.runPromise(loadLikeAssociations(store, hidden)),
      ...pastYears.map((year) => readAtlas(store, year)),
    ]);
    const years: Array<OnThisDayYear> = [];
    for (let i = pastYears.length - 1; i >= 0; i--) {
      const year = Number(pastYears[i]);
      const atlas = loaded[i];
      if (!atlas) {
        continue;
      }
      const entry = extractOnThisDayYear(year, monthDay, zone, visibleAtlas(atlas, hidden), links);
      if (entry) {
        years.push(entry);
      }
    }
    return Response.json(OnThisDayPage.make({ monthDay, zone, years }), { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
