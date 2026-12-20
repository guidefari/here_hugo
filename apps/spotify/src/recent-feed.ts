import { listeningLink } from "../../../packages/spotify-api/listening";
import type { ListeningArchivePage } from "../../../packages/spotify-api/listening";
import { artFor, dayLabel } from "./listening-art";

type Page = typeof ListeningArchivePage.Type;

export type RecentSource = "spotify" | "apple" | "lastfm";

export type RecentHeading = {
  readonly type: "heading";
  readonly key: string;
  readonly label: string;
  readonly note: string | null;
};

export type RecentEntry = {
  readonly type: "play";
  readonly key: string;
  readonly source: RecentSource;
  readonly title: string;
  readonly artist: string;
  readonly album: string;
  readonly href: string | null;
  readonly art: string | null;
  readonly playedAt: number | null;
};

export type RecentRow = RecentHeading | RecentEntry;

export const sourceLabel: Record<RecentSource, string> = {
  spotify: "Spotify",
  apple: "Apple Music",
  lastfm: "Last.fm",
};

function appleRows(page: Page): ReadonlyArray<RecentEntry> {
  const songs = page.apple?.songs ?? [];
  return songs.map((song, index): RecentEntry => ({
    type: "play",
    key: `apple:${index}:${song.id}`,
    source: "apple",
    title: song.title || "Untitled",
    artist: song.artist,
    album: song.album,
    href: song.url,
    art: song.artwork,
    playedAt: null,
  }));
}

export function recentFeed(page: Page): ReadonlyArray<RecentRow> {
  const apple = appleRows(page);
  const seen = new Set<string>();
  const rows: Array<RecentRow> = [];
  if (apple.length) {
    rows.push({
      type: "heading",
      key: "heading:mix",
      label: "Recent mix",
      note: "Newest first within each service. Apple Music doesn’t share play times.",
    });
  }
  let day = "";
  for (const play of page.recent) {
    const key = `spotify:${play.playedAt}:${play.uri}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const heading = dayLabel(play.playedAt, page.until);
    if (seen.size > apple.length && heading !== day) {
      rows.push({ type: "heading", key: `heading:day:${heading}`, label: heading, note: null });
      day = heading;
    }
    rows.push({
      type: "play",
      key,
      source: play.uri.startsWith("lastfm:") ? "lastfm" : "spotify",
      title: play.title || "Untitled",
      artist: play.artist,
      album: play.album,
      href: listeningLink(play.uri),
      art: artFor(page.artwork, play.uri),
      playedAt: play.playedAt,
    });
    const song = apple[seen.size - 1];
    if (song) {
      rows.push(song);
    }
  }
  rows.push(...apple.slice(seen.size));
  return rows;
}
