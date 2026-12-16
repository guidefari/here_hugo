import { Schema } from "effect";

export const Track = Schema.Struct({
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
  url: Schema.NullOr(Schema.String),
  artwork: Schema.NullOr(Schema.String),
});

export const NowPlaying = Schema.Struct({
  state: Schema.Literals(["playing", "paused", "idle", "disconnected"]),
  track: Schema.NullOr(Track),
});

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
  const response = await fetch("/api/now-playing", {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error("Now playing unavailable");
  }
  return Schema.decodeUnknownSync(NowPlaying)(await response.json());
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
