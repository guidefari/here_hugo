import type { LibraryArtistRef } from "../../../packages/spotify-api/saved-library";
import { pickArt } from "./cover-url";
import { isSpotifyNow } from "./data";
import { sourceLabel } from "./recent-feed";
import type { RecentEntry, RecentRow } from "./recent-feed";
import type { Model } from "./room";
import { albumHref } from "./route";

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

export type Heard = {
  readonly state: "playing" | "paused" | "recent" | "last" | "none" | "loading";
  readonly title: string;
  readonly artist: string;
  readonly album: string;
  readonly artistRefs?: ReadonlyArray<typeof LibraryArtistRef.Type> | undefined;
  readonly albumHref?: string | null;
  readonly spotify?: boolean;
  readonly art: string | null;
  readonly url: string | null;
  readonly service: string | null;
  readonly when: string | null;
};

const silent = { artist: "", album: "", art: null, url: null, service: null, when: null };

const status: Record<Heard["state"], string> = {
  playing: "Now playing",
  paused: "Paused",
  recent: "Recently played",
  last: "Last played",
  none: "Quiet right now",
  loading: "Checking what’s playing",
};

export const heardStatus = ({ state, when, service }: Heard) =>
  `${status[state]}${when ? ` at ${when}` : ""}${service ? ` on ${service}` : ""}`;

export const longestWord = (title: string) =>
  Math.max(0, ...title.split(/\s+/).map((word) => word.length));

const lastEntry = (rows: ReadonlyArray<RecentRow>) =>
  rows.find((row): row is RecentEntry => row.type === "play" && row.playedAt !== null) ?? null;

export const heardNow = (m: typeof Model.Type, rows: ReadonlyArray<RecentRow>): Heard => {
  const now = m.now;
  if (now?.track && (now.state === "playing" || now.state === "paused")) {
    const { title, artist, album, artistRefs, albumRef, artwork, url } = now.track;
    return {
      state: now.state,
      title,
      artist,
      album,
      artistRefs,
      albumHref: albumHref(albumRef),
      spotify: isSpotifyNow(now, url),
      art: pickArt(artwork, albumRef, url),
      url,
      service: now.service ?? null,
      when: null,
    };
  }
  if (now?.state === "idle" && now.recentApple) {
    const { title, artist, album, artwork, url } = now.recentApple;
    return {
      state: "recent",
      title,
      artist,
      album,
      art: artwork,
      url,
      service: "Apple Music",
      when: null,
    };
  }
  const last = lastEntry(rows);
  if (last && last.playedAt !== null) {
    return {
      state: "last",
      title: last.title,
      artist: last.artist,
      album: last.album,
      artistRefs: last.artistRefs,
      albumHref: albumHref(last.albumRef),
      spotify: last.source === "spotify",
      art: last.source === "spotify" ? pickArt(last.art, last.albumRef, last.href) : last.art,
      url: last.href,
      service: sourceLabel[last.source],
      when: clock.format(last.playedAt),
    };
  }
  return (!m.listening && m.listeningLoading) || (m.checking && !now)
    ? { state: "loading", title: "Tuning in…", ...silent }
    : { state: "none", title: "Nothing playing", ...silent };
};
