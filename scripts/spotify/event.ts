import { Option, Schema } from "effect";

const NullableString = Schema.NullOr(Schema.String);
const NullableBoolean = Schema.NullOr(Schema.Boolean);

const HistoryEvent = Schema.Struct({
  ts: Schema.String,
  platform: NullableString,
  ms_played: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  conn_country: NullableString,
  master_metadata_track_name: NullableString,
  master_metadata_album_artist_name: NullableString,
  master_metadata_album_album_name: NullableString,
  spotify_track_uri: NullableString,
  episode_name: NullableString,
  episode_show_name: NullableString,
  spotify_episode_uri: NullableString,
  reason_start: NullableString,
  reason_end: NullableString,
  shuffle: NullableBoolean,
  skipped: NullableBoolean,
  offline: NullableBoolean,
  offline_timestamp: Schema.NullOr(Schema.Number),
  incognito_mode: NullableBoolean,
});

const decode = Schema.decodeUnknownOption(HistoryEvent);

export function normalizeEvent(input: unknown) {
  const result = decode(input);
  if (Option.isNone(result)) {
    throw new Error("Invalid Spotify history event");
  }

  const row = result.value;
  const timestamp = new Date(row.ts);
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(row.ts) ||
    !Number.isFinite(timestamp.getTime()) ||
    timestamp.toISOString().slice(0, 19) !== row.ts.slice(0, 19)
  ) {
    throw new Error("Invalid Spotify history event");
  }

  const track = row.spotify_track_uri;
  const episode = row.spotify_episode_uri;
  if (
    (track === null) === (episode === null) ||
    (track !== null && !/^spotify:track:[^:\s]+$/.test(track)) ||
    (episode !== null && !/^spotify:episode:[^:\s]+$/.test(episode))
  ) {
    throw new Error("Invalid Spotify history event");
  }

  const common = {
    endedAt: timestamp.toISOString(),
    msPlayed: row.ms_played,
    privateSession: row.incognito_mode,
    offline: row.offline,
    offlineTimestamp: row.offline_timestamp,
    skipped: row.skipped,
    shuffle: row.shuffle,
    platform: row.platform,
    country: row.conn_country,
    reasonStart: row.reason_start,
    reasonEnd: row.reason_end,
  };

  if (track !== null) {
    return {
      ...common,
      kind: "track" as const,
      uri: track,
      title: row.master_metadata_track_name,
      artist: row.master_metadata_album_artist_name,
      album: row.master_metadata_album_album_name,
      show: null,
    };
  }

  if (episode === null) {
    throw new Error("Invalid Spotify history event");
  }
  return {
    ...common,
    kind: "episode" as const,
    uri: episode,
    title: row.episode_name,
    artist: null,
    album: null,
    show: row.episode_show_name,
  };
}
