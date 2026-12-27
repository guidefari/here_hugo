import { listeningLink } from "../../../packages/spotify-api/listening";
import type { ListeningArchivePage } from "../../../packages/spotify-api/listening";
import type {
  LibraryAlbumRef,
  LibraryArtistRef,
} from "../../../packages/spotify-api/saved-library";
import type { Heard, Observation } from "../shared/timeline";
import { pickArt } from "./cover-url";
import { artFor, dayLabel } from "./listening-art";

type Page = typeof ListeningArchivePage.Type;
type Seen = typeof Observation.Type;
type HeardItem = typeof Heard.Type;
type Song = Seen["songs"][number];
type Play = Page["recent"][number];

export type RecentSource = "spotify" | "apple" | "lastfm" | "bandcamp";

export type RecentHeading = {
  readonly type: "heading";
  readonly key: string;
  readonly label: string;
  readonly note: string | null;
  readonly group: boolean;
};

export type RecentEntry = {
  readonly type: "play";
  readonly key: string;
  readonly source: RecentSource;
  readonly title: string;
  readonly artist: string;
  readonly album: string;
  readonly artistRefs?: ReadonlyArray<typeof LibraryArtistRef.Type> | undefined;
  readonly albumRef?: typeof LibraryAlbumRef.Type | undefined;
  readonly href: string | null;
  readonly art: string | null;
  readonly label?: string | undefined;
  readonly playedAt: number | null;
  readonly seen: { readonly after: number; readonly at: number } | null;
  readonly heard?: { readonly at: number; readonly until: number } | null;
  readonly batch: string | null;
};

export type RecentRow = RecentHeading | RecentEntry;

export const sourceLabel: Record<RecentSource, string> = {
  spotify: "Spotify",
  apple: "Apple Music",
  lastfm: "Last.fm",
  bandcamp: "Bandcamp",
};

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

const appleEntry = (
  song: Song,
  key: string,
  seen: RecentEntry["seen"],
  batch: string | null = null,
): RecentEntry => ({
  type: "play",
  key,
  source: "apple",
  title: song.title || "Untitled",
  artist: song.artist,
  album: song.album,
  href: song.url,
  art: song.artwork,
  playedAt: null,
  seen,
  batch,
});

const sourceOf = (uri: string): RecentSource => {
  if (uri.startsWith("bandcamp:")) {
    return "bandcamp";
  }
  return uri.startsWith("lastfm:") ? "lastfm" : "spotify";
};

const playEntry = (play: Play, artwork: Readonly<Record<string, string>>): RecentEntry => ({
  type: "play",
  key: `spotify:${play.playedAt}:${play.uri}`,
  source: sourceOf(play.uri),
  title: play.title || "Untitled",
  artist: play.artist,
  album: play.album,
  artistRefs: play.artistRefs,
  albumRef: play.albumRef,
  href: play.url ?? listeningLink(play.uri),
  art: artFor(artwork, play.uri),
  label: play.label,
  playedAt: play.playedAt,
  seen: null,
  batch: null,
});

const heardEntry = (entry: HeardItem, artwork: Readonly<Record<string, string>>): RecentEntry => ({
  type: "play",
  key: `heard:${entry.observedAt}:${entry.uri}`,
  source: sourceOf(entry.uri),
  title: entry.title || "Untitled",
  artist: entry.artist,
  album: entry.album,
  artistRefs: entry.artistRefs,
  albumRef: entry.albumRef,
  href: listeningLink(entry.uri),
  art: artFor(artwork, entry.uri),
  playedAt: null,
  seen: null,
  heard: { at: entry.observedAt, until: entry.checkedAt },
  batch: null,
});

const batchSize = 2;

const timeOf = (entry: RecentEntry) => entry.playedAt ?? entry.heard?.at ?? entry.seen?.at ?? 0;

export type MergeInput = {
  readonly plays: ReadonlyArray<Play>;
  readonly artwork: Readonly<Record<string, string>>;
  readonly observations: ReadonlyArray<Seen>;
  readonly heard?: ReadonlyArray<HeardItem>;
  readonly now: number;
  readonly from: number | null;
  readonly loose?: { readonly at: number; readonly songs: ReadonlyArray<Song> } | null;
  readonly unfinished?: number | null;
};

export function mergeLog(input: MergeInput) {
  const seenPlays = new Set<string>();
  const timed: Array<RecentEntry> = [];
  for (const play of input.plays) {
    const entry = playEntry(play, input.artwork);
    if (!seenPlays.has(entry.key)) {
      seenPlays.add(entry.key);
      timed.push(entry);
    }
  }
  for (const item of input.heard ?? []) {
    const entry = heardEntry(item, input.artwork);
    if (!seenPlays.has(entry.key)) {
      seenPlays.add(entry.key);
      timed.push(entry);
    }
  }
  const observations = [...input.observations]
    .filter((entry) => input.from === null || entry.observedAt >= input.from)
    .sort((a, b) => a.observedAt - b.observedAt);
  const placed = new Set<string>();
  const loose = new Map<string, { at: number; songs: Map<string, Song> }>();
  const addLoose = (day: string, at: number, song: Song) => {
    const group = loose.get(day) ?? { at, songs: new Map<string, Song>() };
    group.at = Math.max(group.at, at);
    group.songs.set(song.id, song);
    loose.set(day, group);
  };
  let previous: Seen | null = null;
  for (const entry of observations) {
    if (entry.reason === "advanced") {
      const after = previous?.checkedAt ?? entry.observedAt;
      const batch = entry.songs.length > batchSize ? `batch:${entry.observedAt}` : null;
      entry.songs.forEach((song, index) => {
        placed.add(song.id);
        timed.push(
          appleEntry(
            song,
            `apple:${entry.observedAt}:${index}:${song.id}`,
            { after: Math.min(after, entry.observedAt), at: entry.observedAt },
            batch,
          ),
        );
      });
    } else {
      const day = dayLabel(entry.observedAt, input.now);
      for (const song of entry.songs) {
        addLoose(day, entry.observedAt, song);
      }
    }
    previous = entry;
  }
  if (input.loose && input.loose.songs.length) {
    for (const song of input.loose.songs) {
      addLoose(dayLabel(input.loose.at, input.now), input.loose.at, song);
    }
  }
  if (input.unfinished) {
    loose.delete(dayLabel(input.unfinished, input.now));
  }
  for (const group of loose.values()) {
    for (const id of placed) {
      group.songs.delete(id);
    }
  }
  const albumArt = new Map<string, string>();
  for (const entry of timed) {
    const art =
      entry.source === "spotify" ? pickArt(entry.art, entry.albumRef, entry.href) : entry.art;
    if (art && entry.album) {
      albumArt.set(`${entry.artist}\u0000${entry.album}`, art);
    }
  }
  timed.forEach((entry, index) => {
    const art = entry.art ?? albumArt.get(`${entry.artist}\u0000${entry.album}`) ?? null;
    if (art !== entry.art) {
      timed[index] = { ...entry, art };
    }
  });
  timed.sort((a, b) => timeOf(b) - timeOf(a));
  const days: Array<string> = [];
  const byDay = new Map<string, Array<RecentEntry>>();
  for (const entry of timed) {
    const day = dayLabel(timeOf(entry), input.now);
    if (!byDay.has(day)) {
      byDay.set(day, []);
      days.push(day);
    }
    byDay.get(day)?.push(entry);
  }
  for (const [day, group] of loose) {
    if (group.songs.size && !byDay.has(day)) {
      byDay.set(day, []);
      days.push(day);
    }
  }
  const rows: Array<RecentRow> = [];
  for (const day of days) {
    rows.push({ type: "heading", key: `heading:day:${day}`, label: day, note: null, group: false });
    const entries = byDay.get(day) ?? [];
    let open: string | null = null;
    for (const entry of entries) {
      if (entry.batch && entry.batch !== open) {
        const batch = entry.batch;
        const size = entries.filter((other) => other.batch === batch).length;
        rows.push({
          type: "heading",
          key: `heading:${batch}`,
          label: "Showed up together on Apple Music",
          note: `${size} songs appeared at ${clock.format(timeOf(entry))}. Apple doesn’t share when each one played.`,
          group: true,
        });
      }
      open = entry.batch;
      rows.push(entry);
    }
    const extra = loose.get(day);
    if (extra && extra.songs.size) {
      rows.push({
        type: "heading",
        key: `heading:apple:${day}`,
        label: "Also on Apple Music",
        note: `In the recently played list at ${clock.format(extra.at)}. Apple doesn’t share when these played.`,
        group: true,
      });
      [...extra.songs.values()].forEach((song, index) =>
        rows.push(appleEntry(song, `apple:loose:${day}:${index}:${song.id}`, null)),
      );
    }
  }
  return rows;
}

export function recentFeed(
  page: Page,
  observations: ReadonlyArray<Seen> = [],
  { paging = false } = {},
) {
  const oldest = page.recent.reduce((low, play) => Math.min(low, play.playedAt), Infinity);
  const from = page.nextCursor && Number.isFinite(oldest) ? oldest : null;
  return mergeLog({
    unfinished: paging ? from : null,
    plays: page.recent,
    artwork: page.artwork,
    observations,
    now: page.until,
    from,
    loose: observations.length
      ? null
      : page.apple
        ? { at: page.apple.checkedAt, songs: page.apple.songs }
        : null,
  });
}
