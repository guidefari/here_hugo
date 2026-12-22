import { Schema } from "effect";
import { LibraryAlbumRef, LibraryArtistRef } from "../../../packages/spotify-api/saved-library";

export const production =
  typeof location !== "undefined" &&
  ["music.guidefari.com", "spotify.guidefari.com"].includes(location.hostname);

export const broadcast =
  production ||
  typeof location === "undefined" ||
  !new URLSearchParams(location.search).has("archive");

export const remindersAvailable =
  typeof window !== "undefined" && broadcast && import.meta.env.VITE_LISTENING_REMINDERS === "true";
export const remindersEnabled =
  remindersAvailable && (!production || location.hostname === "music.guidefari.com");

export const Track = Schema.Struct({
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
  url: Schema.NullOr(Schema.String),
  artwork: Schema.NullOr(Schema.String),
});

export const NowPlaying = Schema.Struct({
  recentApple: Schema.optionalKey(Track),
  service: Schema.optionalKey(Schema.Literals(["Spotify", "Apple Music", "Bandcamp"])),
  state: Schema.Literals(["playing", "paused", "idle", "disconnected"]),
  track: Schema.NullOr(Track),
});

export const PlaybackFeed = Schema.Struct({
  ...NowPlaying.fields,
  track: Schema.NullOr(
    Schema.Struct({
      ...Track.fields,
      albumRef: Schema.optionalKey(LibraryAlbumRef),
      artistRefs: Schema.optionalKey(Schema.Array(LibraryArtistRef)),
    }),
  ),
});

export const isSpotifyNow = (
  now: typeof PlaybackFeed.Type | null | undefined,
  url: string | null | undefined,
) => (now?.service ?? "Spotify") === "Spotify" && !url?.startsWith("https://music.apple.com/");

export const Recording = Schema.Struct({
  ...Track.fields,
  events: Schema.Int,
  hours: Schema.Number,
  endedAt: Schema.String,
});
export const Page = Schema.Struct({ items: Schema.Array(Recording), more: Schema.Boolean });
export const Filter = Schema.Struct({
  year: Schema.String,
  sort: Schema.Literals(["top", "recent", "repeat", "rediscover"]),
  q: Schema.String,
  offset: Schema.Int,
});
export async function explore(filter: typeof Filter.Type, signal: AbortSignal) {
  const params = new URLSearchParams({ ...filter, offset: String(filter.offset) });
  const response = await fetch(`/api/explore?${params}`, { signal, cache: "no-store" });
  if (!response.ok) {
    throw new Error("Archive unavailable");
  }
  return Schema.decodeUnknownSync(Page)(await response.json());
}

export const Archive = Schema.Struct({
  events: Schema.Number,
  tracks: Schema.Number,
  hours: Schema.Number,
  scrobbles: Schema.NullOr(Schema.Number),
  overlap: Schema.optionalKey(
    Schema.NullOr(
      Schema.Struct({
        entries: Schema.Int,
        groups: Schema.Int,
        shared: Schema.Int,
        allThree: Schema.Int,
      }),
    ),
  ),
  library: Schema.NullOr(
    Schema.Struct({
      saved: Schema.Int,
      playlists: Schema.Int,
      entries: Schema.Int,
      matched: Schema.Int,
    }),
  ),
  years: Schema.Array(
    Schema.Struct({
      year: Schema.Number,
      events: Schema.Number,
      hours: Schema.Number,
    }),
  ),
  recent: Schema.Array(
    Schema.Struct({
      title: Schema.String,
      artist: Schema.String,
      endedAt: Schema.String,
    }),
  ),
});

export const readNowPlaying = async () => {
  const response = await fetch("/api/now-playing?recent=apple", {
    signal: AbortSignal.timeout(10_000),
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error("Now playing unavailable");
  }
  const current = Schema.decodeUnknownSync(PlaybackFeed)(await response.json());
  if (broadcast && current.state === "paused") {
    return PlaybackFeed.make({ state: "idle", track: null });
  }
  return current;
};

export const readArchive = async () => {
  const response = await fetch("/api/archive", { credentials: "same-origin", cache: "no-store" });
  if (response.status === 403) {
    return { status: "private" as const, data: null };
  }
  if (!response.ok) {
    throw new Error("Archive unavailable");
  }
  return {
    status: "ready" as const,
    data: Schema.decodeUnknownSync(Archive)(await response.json()),
  };
};

export const safeLink = (value: string | null) => {
  if (!value) {
    return null;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
};
