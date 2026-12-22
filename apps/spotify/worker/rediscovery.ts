import { Effect } from "effect";
import { atlasYears } from "../shared/atlas";
import type { Atlas } from "../shared/atlas";
import { RediscoveryPage } from "../shared/rediscovery";
import type { ForgottenTrack, ListeningEra, RepeatStreak } from "../shared/rediscovery";
import { readAtlas, visibleAtlas } from "./atlas";
import { loadLikeAssociations, playRefs } from "./listening-refs";
import type { LikeAssociations } from "./listening-refs";
import { listeningVisibility } from "./listening-visibility";
import type { Store } from "./poll";

const minTrackPlays = 15;
const quietMs = 180 * 86_400_000;
const minStreakPlays = 5;
const maxTracks = 18;
const maxStreaks = 10;

function dailyRank(day: string, key: string) {
  let hash = 11;
  for (const ch of `${day}:${key}`) {
    hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) % 1_000_000_007;
  }
  return (hash * 48_271) % 1_000_000_007;
}

export function buildRediscovery(
  yearly: ReadonlyArray<{ readonly year: number; readonly atlas: Atlas }>,
  now: number,
  links: LikeAssociations | null,
): RediscoveryPage {
  const cutoff = now - quietMs;
  const daySeed = new Date(now).toISOString().slice(0, 10);
  const trackTotals = new Map<
    string,
    { uri: string; title: string; artist: string; album: string; plays: number; last: number }
  >();
  const dayTrackCounts = new Map<
    string,
    { uri: string; title: string; artist: string; album: string; day: string; plays: number }
  >();
  const eras: Array<ListeningEra> = [];

  for (const { year, atlas } of yearly) {
    let yearPlays = 0;
    let yearMs = 0;
    const artistCounts = new Map<string, number>();
    const albumCounts = new Map<
      string,
      { album: string; artist: string; sample: string; plays: number }
    >();

    for (const [at, id, ms] of atlas.rows) {
      const track = atlas.tracks[id];
      if (!track) {
        continue;
      }
      const [uri, title, artist, album] = track;
      yearPlays += 1;
      if (ms !== null) {
        yearMs += ms;
      }
      if (artist) {
        artistCounts.set(artist, (artistCounts.get(artist) ?? 0) + 1);
      }
      if (album && artist) {
        const albumKey = `${artist}\u0000${album}`;
        const existingAlbum = albumCounts.get(albumKey);
        if (existingAlbum) {
          existingAlbum.plays += 1;
          if (
            !existingAlbum.sample.startsWith("spotify:track:") &&
            uri.startsWith("spotify:track:")
          ) {
            existingAlbum.sample = uri;
          }
        } else {
          albumCounts.set(albumKey, { album, artist, sample: uri, plays: 1 });
        }
      }
      if (uri.startsWith("spotify:track:")) {
        const existing = trackTotals.get(uri);
        if (existing) {
          existing.plays += 1;
          if (at > existing.last) {
            existing.last = at;
          }
        } else {
          trackTotals.set(uri, { uri, title, artist, album, plays: 1, last: at });
        }
        const day = new Date(at).toISOString().slice(0, 10);
        const dayKey = `${day}\u0000${uri}`;
        const streak = dayTrackCounts.get(dayKey);
        if (streak) {
          streak.plays += 1;
        } else {
          dayTrackCounts.set(dayKey, { uri, title, artist, album, day, plays: 1 });
        }
      }
    }

    if (yearPlays > 0) {
      let topArtist = "";
      let topArtistPlays = 0;
      for (const [name, count] of artistCounts) {
        if (count > topArtistPlays) {
          topArtistPlays = count;
          topArtist = name;
        }
      }
      let topAlbumEntry: { album: string; artist: string; sample: string; plays: number } | null =
        null;
      for (const entry of albumCounts.values()) {
        if (!topAlbumEntry || entry.plays > topAlbumEntry.plays) {
          topAlbumEntry = entry;
        }
      }
      if (topAlbumEntry) {
        const { albumRef } = playRefs(
          { uri: topAlbumEntry.sample, artist: topAlbumEntry.artist, album: topAlbumEntry.album },
          links,
        );
        const base = {
          year,
          plays: yearPlays,
          hours: Math.round((yearMs / 3_600_000) * 10) / 10,
          topArtist: topArtist || topAlbumEntry.artist,
          topAlbum: topAlbumEntry.album,
          topAlbumArtist: topAlbumEntry.artist,
          sample: topAlbumEntry.sample,
        };
        eras.push(albumRef ? { ...base, albumRef } : base);
      }
    }
  }

  eras.sort((a, b) => b.year - a.year);

  const tracks: Array<ForgottenTrack> = [...trackTotals.values()]
    .flatMap((entry) =>
      entry.plays >= minTrackPlays && entry.last <= cutoff
        ? [{ entry, rank: dailyRank(daySeed, entry.uri) }]
        : [],
    )
    .sort((a, b) => a.rank - b.rank)
    .slice(0, maxTracks)
    .map(({ entry }) => ({ ...entry, ...playRefs(entry, links) }));

  const seenStreakUris = new Set<string>();
  const streaks: Array<RepeatStreak> = [];
  const rankedStreaks = [...dayTrackCounts.values()]
    .filter((entry) => entry.plays >= minStreakPlays)
    .sort((a, b) => b.plays - a.plays || b.day.localeCompare(a.day));
  for (const entry of rankedStreaks) {
    if (seenStreakUris.has(entry.uri)) {
      continue;
    }
    seenStreakUris.add(entry.uri);
    streaks.push({ ...entry, ...playRefs(entry, links) });
    if (streaks.length >= maxStreaks) {
      break;
    }
  }

  return RediscoveryPage.make({ tracks, streaks, eras });
}

export async function rediscovery(request: Request, store: Store, now: number) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  }
  try {
    const hidden = await Effect.runPromise(listeningVisibility(store));
    const [links, ...loaded] = await Promise.all([
      Effect.runPromise(loadLikeAssociations(store, hidden)),
      ...atlasYears.map((year) => readAtlas(store, year)),
    ]);
    const yearly = atlasYears.flatMap((year, index) => {
      const atlas = loaded[index];
      return atlas ? [{ year: Number(year), atlas: visibleAtlas(atlas, hidden) }] : [];
    });
    return Response.json(buildRediscovery(yearly, now, links), { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
