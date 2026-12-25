import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Option } from "effect";
import { artistCreditsKey } from "../../../packages/spotify-api/artist-credits";
import type { ArtistCreditIndex } from "../../../packages/spotify-api/artist-credits";
import type { LikedTrack } from "../../../packages/spotify-api/liked-metadata";
import { hiddenListeningTrack, listeningLink } from "../../../packages/spotify-api/listening";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import { normalizeMusicName } from "../../../packages/spotify-api/music-matching";
import { savedAlbumsKey } from "../../../packages/spotify-api/saved-albums";
import type { SavedAlbum } from "../../../packages/spotify-api/saved-albums";
import { LibraryAlbumRef, LibraryArtistRef } from "../../../packages/spotify-api/saved-library";
import type { LibraryService } from "../../../packages/spotify-api/saved-library";
import {
  readDatedLibraryEntries,
  readPlaysSince,
} from "../../../packages/spotify-api/saved-library-d1";
import type {
  DatedLibraryEntry,
  RecentPlayRow,
} from "../../../packages/spotify-api/saved-library-d1";
import {
  RecentlySavedPage,
  recentlySavedPicks,
  recentlySavedWindowDays,
} from "../shared/recently-saved";
import type {
  RecentSavedAlbum,
  RecentSavedArtist,
  RecentSavedDateKind,
} from "../shared/recently-saved";
import { snapshotKey } from "./apple-snapshot";
import type { AppleLibraryEntry } from "./apple-snapshot";
import { artistRefsFor, commaNamesIn, creditSplitter } from "./library-artists";
import { listeningVisibility } from "./listening-visibility";
import {
  parseAppleSnapshot,
  parseArtistCredits,
  parseLikedSnapshot,
  parseSavedAlbumsSnapshot,
} from "./parsed-cache";
import type { Store } from "./poll";

const dayMs = 86_400_000;
const defaultWindowMs = recentlySavedWindowDays * dayMs;
const minRackItems = 8;
const halfLifeDays = 14;
const serviceOrder: ReadonlyArray<typeof LibraryService.Type> = [
  "spotify",
  "apple_music",
  "bandcamp",
  "tidal",
];

type Service = typeof LibraryService.Type;
type Hidden = typeof ListeningVisibility.Type;

export interface RecentlySavedInput {
  readonly now: number;
  readonly hidden: Hidden;
  readonly likes: ReadonlyArray<LikedTrack>;
  readonly completeLikes?: boolean;
  readonly savedAlbums: ReadonlyArray<SavedAlbum>;
  readonly artistCredits: typeof ArtistCreditIndex.Type | null;
  readonly appleAlbums: ReadonlyArray<AppleLibraryEntry>;
  readonly appleTracks: ReadonlyArray<AppleLibraryEntry>;
  readonly appleArtists: ReadonlyArray<AppleLibraryEntry>;
  readonly datedEntries: ReadonlyArray<DatedLibraryEntry>;
  readonly plays: ReadonlyArray<RecentPlayRow> | null;
}

const isUsableAlbum = (title: string) => {
  const trimmed = title.trim();
  return trimmed.length > 0 && trimmed.toLowerCase() !== "unknown album";
};

const normAlbumKey = (lead: string, album: string) =>
  `${normalizeMusicName(lead)}\u0000${normalizeMusicName(album)}`;

const orderServices = (services: ReadonlySet<Service>): [Service, ...Array<Service>] => {
  const ordered = serviceOrder.filter((service) => services.has(service));
  const [first, ...rest] = ordered;
  return first ? [first, ...rest] : ["spotify"];
};

function isHiddenApple(entry: AppleLibraryEntry, hidden: Hidden) {
  const song = entry.url?.match(/\/song\/(\d+)$/)?.[1];
  return (
    hiddenListeningTrack(entry, hidden) ||
    (entry.url !== null && hidden.tracks.includes(entry.url)) ||
    (song !== undefined &&
      (hidden.tracks.includes(`apple:song:${song}`) ||
        hidden.tracks.includes(`https://music.apple.com/song/${song}`)))
  );
}

function isHiddenSpotifyTrack(track: LikedTrack, names: ReadonlyArray<string>, hidden: Hidden) {
  const uri = `spotify:track:${track.trackId}`;
  return (
    hiddenListeningTrack({ ...track, url: listeningLink(uri) }, hidden) ||
    names.some((name) => hidden.artists.includes(name)) ||
    hidden.albums.some((album) => album.album === track.album && names.includes(album.artist))
  );
}

function isHiddenSpotifyAlbum(album: SavedAlbum, hidden: Hidden) {
  const names = album.artists.map((artist) => artist.name);
  return (
    hidden.artists.includes(album.artist) ||
    names.some((name) => hidden.artists.includes(name)) ||
    hidden.albums.some(
      (item) =>
        item.album === album.title && (item.artist === album.artist || names.includes(item.artist)),
    )
  );
}

function isHiddenDatedEntry(entry: DatedLibraryEntry, hidden: Hidden) {
  const artist = entry.kind === "artist" ? entry.artist || entry.title : entry.artist;
  const album = entry.kind === "album" ? entry.album || entry.title : entry.album;
  return (
    hiddenListeningTrack({ artist, album, url: entry.url }, hidden) ||
    (entry.url !== null && hidden.tracks.includes(entry.url))
  );
}

interface AlbumEvent {
  readonly service: Service;
  readonly at: number;
  readonly dateKind: RecentSavedDateKind;
  readonly isFullAlbum: boolean;
  readonly trackKey: string | null;
  readonly title: string;
  readonly artist: string;
  readonly leadArtist: string;
  readonly spotifyAlbumId: string | null;
  readonly artistRefs: ReadonlyArray<typeof LibraryArtistRef.Type>;
  readonly sample: string | null;
  readonly image: string | null;
  readonly url: string | null;
}

interface ArtistEvent {
  readonly service: Service;
  readonly at: number;
  readonly dateKind: RecentSavedDateKind;
  readonly isLead: boolean;
  readonly isTrack: boolean;
  readonly trackKey: string | null;
  readonly albumKey: string | null;
  readonly name: string;
  readonly artistRef: typeof LibraryArtistRef.Type | null;
  readonly albumRef: typeof LibraryAlbumRef.Type | null;
  readonly sample: string | null;
  readonly image: string | null;
  readonly url: string | null;
}

function recencyDecay(now: number, at: number) {
  const ageDays = Math.max(0, (now - at) / dayMs);
  return Math.pow(0.5, ageDays / halfLifeDays);
}

function albumScore(
  now: number,
  album: Pick<RecentSavedAlbum, "latestAt" | "savedAlbum" | "recentSongs" | "playsSince">,
) {
  const recency = recencyDecay(now, album.latestAt);
  const depth = album.savedAlbum
    ? 1.55 + 0.2 * Math.log2(1 + album.recentSongs)
    : 1 + 0.35 * Math.log2(1 + Math.max(0, album.recentSongs - 1));
  const unplayed = album.playsSince !== null && album.playsSince <= 2 ? 1.25 : 1;
  return recency * depth * unplayed;
}

function artistScore(
  now: number,
  artist: Pick<
    RecentSavedArtist,
    "latestAt" | "recentSongs" | "recentAlbums" | "firstEver" | "playsSince"
  >,
) {
  const recency = recencyDecay(now, artist.latestAt);
  const depth =
    1 + 0.35 * Math.log2(1 + artist.recentSongs) + 0.25 * Math.log2(1 + artist.recentAlbums);
  const freshness = artist.firstEver ? 1.15 : 1;
  const unplayed = artist.playsSince !== null && artist.playsSince <= 2 ? 1.2 : 1;
  return recency * depth * freshness * unplayed;
}

function countAtOrAfter(sortedAsc: ReadonlyArray<number> | undefined, since: number) {
  if (!sortedAsc || sortedAsc.length === 0) {
    return 0;
  }
  let lo = 0;
  let hi = sortedAsc.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((sortedAsc[mid] ?? 0) < since) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return sortedAsc.length - lo;
}

export function buildRecentlySaved(input: RecentlySavedInput): RecentlySavedPage {
  const { now, hidden, artistCredits } = input;
  const completeLikes = input.completeLikes ?? true;
  const split = creditSplitter(
    artistCredits,
    commaNamesIn(artistCredits, () => false),
  );

  const albumEvents: Array<AlbumEvent> = [];
  const artistEvents: Array<ArtistEvent> = [];

  for (const track of input.likes) {
    const uri = `spotify:track:${track.trackId}`;
    const names = split(uri, track.artist);
    if (isHiddenSpotifyTrack(track, names, hidden)) {
      continue;
    }
    const refs = artistRefsFor(track, artistCredits, hidden);
    const lead = refs[0]?.name ?? names[0] ?? track.artist;
    const albumRef = track.albumId
      ? LibraryAlbumRef.make({ service: "spotify", id: track.albumId })
      : null;

    if (isUsableAlbum(track.album) && lead.trim().length > 0) {
      albumEvents.push({
        service: "spotify",
        at: track.savedAt,
        dateKind: "saved",
        isFullAlbum: false,
        trackKey: `spotify:track:${track.trackId}`,
        title: track.album,
        artist: track.artist,
        leadArtist: lead,
        spotifyAlbumId: track.albumId ?? null,
        artistRefs: refs,
        sample: uri,
        image: null,
        url: track.albumId ? `https://open.spotify.com/album/${track.albumId}` : listeningLink(uri),
      });
    }

    const albumKey = isUsableAlbum(track.album) ? normAlbumKey(lead, track.album) : null;
    if (refs.length > 0) {
      refs.forEach((ref, index) => {
        artistEvents.push({
          service: "spotify",
          at: track.savedAt,
          dateKind: "saved",
          isLead: index === 0,
          isTrack: true,
          trackKey: uri,
          albumKey,
          name: ref.name,
          artistRef: ref,
          albumRef,
          sample: uri,
          image: null,
          url: `https://open.spotify.com/artist/${ref.id}`,
        });
      });
    } else {
      names.forEach((name, index) => {
        if (!name.trim()) {
          return;
        }
        artistEvents.push({
          service: "spotify",
          at: track.savedAt,
          dateKind: "saved",
          isLead: index === 0,
          isTrack: true,
          trackKey: uri,
          albumKey,
          name,
          artistRef: null,
          albumRef,
          sample: uri,
          image: null,
          url: null,
        });
      });
    }
  }

  for (const album of input.savedAlbums) {
    if (isHiddenSpotifyAlbum(album, hidden)) {
      continue;
    }
    const refs = album.artists.map(({ id, name }) =>
      LibraryArtistRef.make({ service: "spotify", id, name }),
    );
    const lead = refs[0]?.name ?? album.artist;
    const albumRef = LibraryAlbumRef.make({ service: "spotify", id: album.albumId });

    if (isUsableAlbum(album.title) && lead.trim().length > 0) {
      albumEvents.push({
        service: "spotify",
        at: album.savedAt,
        dateKind: "saved",
        isFullAlbum: true,
        trackKey: null,
        title: album.title,
        artist: album.artist,
        leadArtist: lead,
        spotifyAlbumId: album.albumId,
        artistRefs: refs,
        sample: null,
        image: album.image,
        url: `https://open.spotify.com/album/${album.albumId}`,
      });
    }

    const albumKey = isUsableAlbum(album.title) ? normAlbumKey(lead, album.title) : null;
    refs.forEach((ref, index) => {
      artistEvents.push({
        service: "spotify",
        at: album.savedAt,
        dateKind: "saved",
        isLead: index === 0,
        isTrack: false,
        trackKey: null,
        albumKey,
        name: ref.name,
        artistRef: ref,
        albumRef,
        sample: null,
        image: album.image,
        url: `https://open.spotify.com/artist/${ref.id}`,
      });
    });
  }

  for (const entry of input.appleAlbums) {
    const at = entry.savedAt ?? entry.seenAt ?? null;
    if (at === null || isHiddenApple(entry, hidden)) {
      continue;
    }
    const dateKind: RecentSavedDateKind = entry.savedAt !== null ? "saved" : "seen";
    const title = entry.album || entry.title;
    const artist = entry.artist;
    if (isUsableAlbum(title) && artist.trim().length > 0) {
      albumEvents.push({
        service: "apple_music",
        at,
        dateKind,
        isFullAlbum: true,
        trackKey: null,
        title,
        artist,
        leadArtist: artist,
        spotifyAlbumId: null,
        artistRefs: [],
        sample: null,
        image: entry.image,
        url: entry.url,
      });
      artistEvents.push({
        service: "apple_music",
        at,
        dateKind,
        isLead: true,
        isTrack: false,
        trackKey: null,
        albumKey: normAlbumKey(artist, title),
        name: artist,
        artistRef: null,
        albumRef: null,
        sample: null,
        image: entry.image,
        url: null,
      });
    }
  }

  for (const entry of input.appleTracks) {
    const at = entry.savedAt ?? entry.seenAt ?? null;
    if (at === null || isHiddenApple(entry, hidden)) {
      continue;
    }
    const dateKind: RecentSavedDateKind = entry.savedAt !== null ? "saved" : "seen";
    const trackKey = entry.url ?? `apple:${entry.artist}:${entry.album}:${entry.title}`;
    if (isUsableAlbum(entry.album) && entry.artist.trim().length > 0) {
      albumEvents.push({
        service: "apple_music",
        at,
        dateKind,
        isFullAlbum: false,
        trackKey,
        title: entry.album,
        artist: entry.artist,
        leadArtist: entry.artist,
        spotifyAlbumId: null,
        artistRefs: [],
        sample: null,
        image: entry.image,
        url: entry.url,
      });
    }
    if (entry.artist.trim().length > 0) {
      artistEvents.push({
        service: "apple_music",
        at,
        dateKind,
        isLead: true,
        isTrack: true,
        trackKey,
        albumKey: isUsableAlbum(entry.album) ? normAlbumKey(entry.artist, entry.album) : null,
        name: entry.artist,
        artistRef: null,
        albumRef: null,
        sample: null,
        image: entry.image,
        url: null,
      });
    }
  }

  for (const entry of input.appleArtists) {
    const at = entry.savedAt ?? entry.seenAt ?? null;
    if (at === null || isHiddenApple(entry, hidden)) {
      continue;
    }
    const dateKind: RecentSavedDateKind = entry.savedAt !== null ? "saved" : "seen";
    const name = entry.artist || entry.title;
    if (name.trim().length > 0) {
      artistEvents.push({
        service: "apple_music",
        at,
        dateKind,
        isLead: true,
        isTrack: false,
        trackKey: null,
        albumKey: null,
        name,
        artistRef: null,
        albumRef: null,
        sample: null,
        image: entry.image,
        url: entry.url,
      });
    }
  }

  for (const entry of input.datedEntries) {
    const at = entry.savedAt ?? entry.seenAt;
    if (at === null || isHiddenDatedEntry(entry, hidden)) {
      continue;
    }
    const dateKind: RecentSavedDateKind = entry.savedAt !== null ? "saved" : "seen";
    if (entry.kind === "album") {
      const title = entry.album || entry.title;
      const artist = entry.artist;
      if (isUsableAlbum(title) && artist.trim().length > 0) {
        albumEvents.push({
          service: entry.service,
          at,
          dateKind,
          isFullAlbum: true,
          trackKey: null,
          title,
          artist,
          leadArtist: artist,
          spotifyAlbumId: null,
          artistRefs: [],
          sample: null,
          image: null,
          url: entry.url,
        });
        artistEvents.push({
          service: entry.service,
          at,
          dateKind,
          isLead: true,
          isTrack: false,
          trackKey: null,
          albumKey: normAlbumKey(artist, title),
          name: artist,
          artistRef: null,
          albumRef: null,
          sample: null,
          image: null,
          url: null,
        });
      }
    } else if (entry.kind === "track") {
      const trackKey =
        entry.url ?? `${entry.service}:${entry.artist}:${entry.album}:${entry.title}`;
      if (isUsableAlbum(entry.album) && entry.artist.trim().length > 0) {
        albumEvents.push({
          service: entry.service,
          at,
          dateKind,
          isFullAlbum: false,
          trackKey,
          title: entry.album,
          artist: entry.artist,
          leadArtist: entry.artist,
          spotifyAlbumId: null,
          artistRefs: [],
          sample: null,
          image: null,
          url: entry.url,
        });
      }
      if (entry.artist.trim().length > 0) {
        artistEvents.push({
          service: entry.service,
          at,
          dateKind,
          isLead: true,
          isTrack: true,
          trackKey,
          albumKey: isUsableAlbum(entry.album) ? normAlbumKey(entry.artist, entry.album) : null,
          name: entry.artist,
          artistRef: null,
          albumRef: null,
          sample: null,
          image: null,
          url: null,
        });
      }
    } else if (entry.kind === "artist") {
      const name = entry.artist || entry.title;
      if (name.trim().length > 0) {
        artistEvents.push({
          service: entry.service,
          at,
          dateKind,
          isLead: true,
          isTrack: false,
          trackKey: null,
          albumKey: null,
          name,
          artistRef: null,
          albumRef: null,
          sample: null,
          image: null,
          url: entry.url,
        });
      }
    }
  }

  // Build normalized-key → spotifyAlbumId map so cross-service albums merge cleanly
  const spotifyAlbumByNorm = new Map<string, string>();
  const spotifyLatestByNorm = new Map<string, number>();
  for (const event of albumEvents) {
    if (!event.spotifyAlbumId) {
      continue;
    }
    const norm = normAlbumKey(event.leadArtist, event.title);
    const prevAt = spotifyLatestByNorm.get(norm) ?? -1;
    if (event.at >= prevAt) {
      spotifyLatestByNorm.set(norm, event.at);
      spotifyAlbumByNorm.set(norm, event.spotifyAlbumId);
    }
  }

  const albumBucketKey = (event: AlbumEvent) => {
    const norm = normAlbumKey(event.leadArtist, event.title);
    const spotifyId = event.spotifyAlbumId ?? spotifyAlbumByNorm.get(norm) ?? null;
    return spotifyId ? `spotify:album:${spotifyId}` : `album:${norm}`;
  };

  // Determine effective cutoff (90 days default; widen if fewer than 8 distinct recent albums exist)
  let cutoff = now - defaultWindowMs;
  const recentAlbumKeysInDefault = new Set<string>();
  for (const event of albumEvents) {
    if (event.at >= cutoff && event.at <= now) {
      recentAlbumKeysInDefault.add(albumBucketKey(event));
    }
  }
  if (recentAlbumKeysInDefault.size < minRackItems && albumEvents.length > 0) {
    const latestPerBucket = new Map<string, number>();
    for (const event of albumEvents) {
      if (event.at > now) {
        continue;
      }
      const key = albumBucketKey(event);
      const prev = latestPerBucket.get(key) ?? -1;
      if (event.at > prev) {
        latestPerBucket.set(key, event.at);
      }
    }
    const sorted = [...latestPerBucket.values()].sort((a, b) => b - a);
    const nth = sorted[Math.min(sorted.length, recentlySavedPicks) - 1];
    if (nth !== undefined && nth < cutoff) {
      cutoff = nth;
    }
  }
  const windowDays = Math.max(
    recentlySavedWindowDays,
    Math.ceil(Math.max(0, now - cutoff) / dayMs),
  );

  // Index play timestamps by album and artist when plays are available
  let playsByAlbum: Map<string, Array<number>> | null = null;
  let playsByArtist: Map<string, Array<number>> | null = null;
  if (input.plays !== null) {
    playsByAlbum = new Map();
    playsByArtist = new Map();
    for (const play of input.plays) {
      const names = split(play.uri, play.artist);
      const lead = names[0] ?? play.artist;
      if (isUsableAlbum(play.album) && lead.trim().length > 0) {
        const key = normAlbumKey(lead, play.album);
        const list = playsByAlbum.get(key);
        if (list) {
          list.push(play.playedAt);
        } else {
          playsByAlbum.set(key, [play.playedAt]);
        }
      }
      for (const name of names) {
        const key = normalizeMusicName(name);
        if (!key) {
          continue;
        }
        const list = playsByArtist.get(key);
        if (list) {
          list.push(play.playedAt);
        } else {
          playsByArtist.set(key, [play.playedAt]);
        }
      }
    }
    for (const list of playsByAlbum.values()) {
      list.sort((a, b) => a - b);
    }
    for (const list of playsByArtist.values()) {
      list.sort((a, b) => a - b);
    }
  }

  // Aggregate albums (group all events per album, then split recent burst vs prior history)
  const albumGroups = new Map<string, Array<AlbumEvent>>();
  for (const event of albumEvents) {
    if (event.at > now) {
      continue;
    }
    const key = albumBucketKey(event);
    const list = albumGroups.get(key);
    if (list) {
      list.push(event);
    } else {
      albumGroups.set(key, [event]);
    }
  }

  const albums: Array<RecentSavedAlbum> = [];
  for (const [key, group] of albumGroups) {
    let latestAt = -1;
    let firstAllTimeAt = Number.POSITIVE_INFINITY;
    for (const event of group) {
      if (event.at > latestAt) {
        latestAt = event.at;
      }
      if (event.at < firstAllTimeAt) {
        firstAllTimeAt = event.at;
      }
    }
    if (latestAt < cutoff) {
      continue;
    }
    const localStart = latestAt - defaultWindowMs;
    const services = new Set<Service>();
    const recentTrackKeys = new Set<string>();
    const allTrackKeys = new Set<string>();
    let savedAlbum = false;
    let firstRecentAt = Number.POSITIVE_INFINITY;
    let hasExactSaved = false;
    let spotifyAlbumId: string | null = null;
    let artistRefs: ReadonlyArray<typeof LibraryArtistRef.Type> = [];
    let sample: string | null = null;
    let image: string | null = null;
    let url: string | null = null;
    let title = "";
    let artist = "";
    let leadArtist = "";
    let bestRecentAt = -1;
    let albumEventArtist: string | null = null;
    let albumEventArtistRefs: ReadonlyArray<typeof LibraryArtistRef.Type> = [];
    const recentTrackArtistLists: Array<ReadonlyArray<string>> = [];
    const recentArtistRefByName = new Map<string, typeof LibraryArtistRef.Type>();

    for (const event of group) {
      if (event.trackKey) {
        allTrackKeys.add(event.trackKey);
      }
      if (!spotifyAlbumId && event.spotifyAlbumId) {
        spotifyAlbumId = event.spotifyAlbumId;
      }
      if (!artistRefs.length && event.artistRefs.length) {
        artistRefs = event.artistRefs;
      }
      if (!sample && event.sample) {
        sample = event.sample;
      }
      if (!image && event.image) {
        image = event.image;
      }
      if (!url && event.url) {
        url = event.url;
      }
      if (event.at < localStart) {
        continue;
      }
      services.add(event.service);
      if (event.isFullAlbum) {
        savedAlbum = true;
        albumEventArtist = event.artist;
        if (event.artistRefs.length) {
          albumEventArtistRefs = event.artistRefs;
        }
      } else {
        const parts = event.artistRefs.length
          ? event.artistRefs.map((ref) => ref.name)
          : split(event.sample ?? "", event.artist);
        recentTrackArtistLists.push(parts.length ? parts : [event.artist]);
      }
      for (const ref of event.artistRefs) {
        recentArtistRefByName.set(ref.name, ref);
      }
      if (event.trackKey) {
        recentTrackKeys.add(event.trackKey);
      }
      if (event.dateKind === "saved") {
        hasExactSaved = true;
      }
      if (event.at < firstRecentAt) {
        firstRecentAt = event.at;
      }
      if (event.at >= bestRecentAt) {
        bestRecentAt = event.at;
        title = event.title;
        artist = event.artist;
        leadArtist = event.leadArtist;
        if (event.artistRefs.length) {
          artistRefs = event.artistRefs;
        }
        if (event.sample) {
          sample = event.sample;
        }
        if (event.image) {
          image = event.image;
        }
        if (event.url) {
          url = event.url;
        }
      }
    }

    if (albumEventArtist) {
      artist = albumEventArtist;
      if (albumEventArtistRefs.length) {
        artistRefs = albumEventArtistRefs;
      }
    } else if (recentTrackArtistLists.length > 1) {
      const firstList = recentTrackArtistLists[0] ?? [];
      const common = firstList.filter((name) =>
        recentTrackArtistLists.every((list) => list.includes(name)),
      );
      if (common.length > 0) {
        artist = common.join(", ");
        leadArtist = common[0] ?? leadArtist;
        const matchedRefs = common.flatMap((name) => {
          const ref = recentArtistRefByName.get(name);
          return ref ? [ref] : [];
        });
        artistRefs = matchedRefs.length === common.length ? matchedRefs : [];
      }
    }

    const normKey = normAlbumKey(leadArtist, title);
    const playsSince =
      playsByAlbum === null ? null : countAtOrAfter(playsByAlbum.get(normKey), firstRecentAt);
    const base = {
      key,
      title,
      artist,
      services: orderServices(services),
      savedAlbum,
      recentSongs: recentTrackKeys.size,
      totalSongs: Math.max(allTrackKeys.size, recentTrackKeys.size),
      isNew: completeLikes && firstAllTimeAt >= localStart,
      latestAt,
      dateKind: hasExactSaved ? ("saved" as const) : ("seen" as const),
      playsSince,
      url,
      image,
      sample,
    };
    const withAlbumRef = spotifyAlbumId
      ? { ...base, albumRef: LibraryAlbumRef.make({ service: "spotify", id: spotifyAlbumId }) }
      : base;
    albums.push(artistRefs.length > 0 ? { ...withAlbumRef, artistRefs } : withAlbumRef);
  }

  albums.sort(
    (a, b) =>
      albumScore(now, b) - albumScore(now, a) ||
      b.latestAt - a.latestAt ||
      a.title.localeCompare(b.title),
  );
  const topAlbums = albums.slice(0, recentlySavedPicks);

  // Aggregate artists (group all events per artist, then split recent burst vs prior history)
  const artistGroups = new Map<string, { normName: string; events: Array<ArtistEvent> }>();
  for (const event of artistEvents) {
    if (event.at > now) {
      continue;
    }
    const normName = normalizeMusicName(event.name);
    if (!normName) {
      continue;
    }
    const key = `artist:${normName}`;
    const existing = artistGroups.get(key);
    if (existing) {
      existing.events.push(event);
    } else {
      artistGroups.set(key, { normName, events: [event] });
    }
  }

  const artists: Array<RecentSavedArtist> = [];
  for (const [key, { normName, events }] of artistGroups) {
    let latestAt = -1;
    for (const event of events) {
      if (event.at > latestAt) {
        latestAt = event.at;
      }
    }
    if (latestAt < cutoff) {
      continue;
    }
    const localStart = latestAt - defaultWindowMs;
    const services = new Set<Service>();
    const recentTrackKeys = new Set<string>();
    const allTrackKeys = new Set<string>();
    const recentAlbumKeys = new Set<string>();
    let recentLeadCount = 0;
    let recentEventCount = 0;
    let previousSaveAt: number | null = null;
    let firstRecentAt = Number.POSITIVE_INFINITY;
    let hasExactSaved = false;
    let artistRef: typeof LibraryArtistRef.Type | null = null;
    let albumRef: typeof LibraryAlbumRef.Type | null = null;
    let sample: string | null = null;
    let image: string | null = null;
    let url: string | null = null;
    let name = "";
    let bestRecentAt = -1;
    let coverAt = -1;

    for (const event of events) {
      if (event.trackKey) {
        allTrackKeys.add(event.trackKey);
      }
      if (!artistRef && event.artistRef) {
        artistRef = event.artistRef;
      }
      if (!url && event.url) {
        url = event.url;
      }
      if (event.at < localStart) {
        if (previousSaveAt === null || event.at > previousSaveAt) {
          previousSaveAt = event.at;
        }
        continue;
      }
      recentEventCount += 1;
      if (event.isLead) {
        recentLeadCount += 1;
      }
      services.add(event.service);
      if (event.trackKey) {
        recentTrackKeys.add(event.trackKey);
      }
      if (event.albumKey) {
        recentAlbumKeys.add(event.albumKey);
      }
      if (event.dateKind === "saved") {
        hasExactSaved = true;
      }
      if (event.at < firstRecentAt) {
        firstRecentAt = event.at;
      }
      if (event.at >= bestRecentAt) {
        bestRecentAt = event.at;
        name = event.name;
        if (event.artistRef) {
          artistRef = event.artistRef;
        }
        if (event.url) {
          url = event.url;
        }
      }
      if ((event.albumRef || event.sample || event.image) && event.at >= coverAt) {
        coverAt = event.at;
        albumRef = event.albumRef;
        sample = event.sample;
        image = event.image;
      }
    }

    if (recentLeadCount === 0 && recentEventCount < 2) {
      continue;
    }

    const playsSince =
      playsByArtist === null ? null : countAtOrAfter(playsByArtist.get(normName), firstRecentAt);
    const base = {
      key,
      name,
      services: orderServices(services),
      recentSongs: recentTrackKeys.size,
      totalSongs: Math.max(allTrackKeys.size, recentTrackKeys.size),
      recentAlbums: recentAlbumKeys.size,
      firstEver: completeLikes && previousSaveAt === null,
      previousSaveAt,
      latestAt,
      dateKind: hasExactSaved ? ("saved" as const) : ("seen" as const),
      playsSince,
      url,
      image,
      sample,
    };
    const withAlbumRef = albumRef ? { ...base, albumRef } : base;
    artists.push(artistRef ? { ...withAlbumRef, artistRef } : withAlbumRef);
  }

  artists.sort(
    (a, b) =>
      artistScore(now, b) - artistScore(now, a) ||
      b.latestAt - a.latestAt ||
      a.name.localeCompare(b.name),
  );
  const topArtists = artists.slice(0, recentlySavedPicks);

  return RecentlySavedPage.make({ windowDays, albums: topAlbums, artists: topArtists });
}

function optionalKv(store: Store, key: string) {
  return Effect.tryPromise(() => store.get(key)).pipe(Effect.option, Effect.map(Option.getOrNull));
}

export async function recentlySaved(
  request: Request,
  binding: D1Database | undefined,
  current: Store,
  now: number,
): Promise<Response> {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  }
  return Effect.gen(function* () {
    const hidden = yield* listeningVisibility(current);
    const [
      rawLikes,
      rawAlbums,
      rawCredits,
      rawAppleAlbums,
      rawAppleTracks,
      rawAppleArtists,
      datedEntries,
    ] = yield* Effect.all(
      [
        optionalKv(current, "spotify:likes:v1"),
        optionalKv(current, savedAlbumsKey),
        optionalKv(current, artistCreditsKey),
        optionalKv(current, snapshotKey("album")),
        optionalKv(current, snapshotKey("track")),
        optionalKv(current, snapshotKey("artist")),
        binding
          ? readDatedLibraryEntries(binding, hidden).pipe(Effect.catch(() => Effect.succeed([])))
          : Effect.succeed([]),
      ],
      { concurrency: "unbounded" },
    );

    const likedSnapshot = rawLikes
      ? yield* Effect.try(() => parseLikedSnapshot(rawLikes)).pipe(
          Effect.catch(() => Effect.succeed(null)),
        )
      : null;
    const likes = likedSnapshot?.tracks ?? [];
    const completeLikes = (likedSnapshot?.completed ?? 0) > 0;
    const savedAlbums = rawAlbums
      ? yield* Effect.try(() => parseSavedAlbumsSnapshot(rawAlbums).albums).pipe(
          Effect.catch(() => Effect.succeed([])),
        )
      : [];
    const artistCredits = rawCredits
      ? yield* Effect.try(() => parseArtistCredits(rawCredits)).pipe(
          Effect.catch(() => Effect.succeed(null)),
        )
      : null;
    const appleAlbums = rawAppleAlbums
      ? yield* Effect.try(() => parseAppleSnapshot("album", rawAppleAlbums).items).pipe(
          Effect.catch(() => Effect.succeed([])),
        )
      : [];
    const appleTracks = rawAppleTracks
      ? yield* Effect.try(() => parseAppleSnapshot("track", rawAppleTracks).items).pipe(
          Effect.catch(() => Effect.succeed([])),
        )
      : [];
    const appleArtists = rawAppleArtists
      ? yield* Effect.try(() => parseAppleSnapshot("artist", rawAppleArtists).items).pipe(
          Effect.catch(() => Effect.succeed([])),
        )
      : [];

    // First pass without plays to determine the effective window start for D1 play lookup
    const probe = buildRecentlySaved({
      now,
      hidden,
      likes,
      completeLikes,
      savedAlbums,
      artistCredits,
      appleAlbums,
      appleTracks,
      appleArtists,
      datedEntries,
      plays: null,
    });

    const plays =
      binding && (probe.albums.length > 0 || probe.artists.length > 0)
        ? yield* readPlaysSince(binding, {
            since: now - probe.windowDays * dayMs,
            hidden,
          }).pipe(Effect.catch(() => Effect.succeed(null)))
        : null;

    const page =
      plays === null
        ? probe
        : buildRecentlySaved({
            now,
            hidden,
            likes,
            completeLikes,
            savedAlbums,
            artistCredits,
            appleAlbums,
            appleTracks,
            appleArtists,
            datedEntries,
            plays,
          });
    return Response.json(page, { headers });
  }).pipe(
    Effect.catch(() => Effect.succeed(new Response(null, { status: 503, headers }))),
    Effect.runPromise,
  );
}
