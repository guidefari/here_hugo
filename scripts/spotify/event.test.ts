import { describe, expect, it } from "vitest";
import { normalizeEvent } from "./event";

const track = {
  ts: "2024-01-02T03:04:05Z",
  platform: "android",
  ms_played: 1234,
  conn_country: "US",
  ip_addr: "sensitive-ip",
  master_metadata_track_name: "Song",
  master_metadata_album_artist_name: "Artist",
  master_metadata_album_album_name: "Album",
  spotify_track_uri: "spotify:track:123",
  episode_name: null,
  episode_show_name: null,
  spotify_episode_uri: null,
  reason_start: "trackdone",
  reason_end: "endplay",
  shuffle: false,
  skipped: true,
  offline: null,
  offline_timestamp: 123_456,
  incognito_mode: null,
};

describe("normalizeEvent", () => {
  it("normalizes a track without exposing unused fields", () => {
    expect(normalizeEvent(track)).toEqual({
      kind: "track",
      uri: "spotify:track:123",
      endedAt: "2024-01-02T03:04:05.000Z",
      msPlayed: 1234,
      title: "Song",
      artist: "Artist",
      album: "Album",
      show: null,
      privateSession: null,
      offline: null,
      offlineTimestamp: 123_456,
      skipped: true,
      shuffle: false,
      platform: "android",
      country: "US",
      reasonStart: "trackdone",
      reasonEnd: "endplay",
    });
  });

  it("normalizes an episode and clears track metadata", () => {
    expect(
      normalizeEvent({
        ...track,
        spotify_track_uri: null,
        spotify_episode_uri: "spotify:episode:456",
        episode_name: "Episode",
        episode_show_name: "Show",
        incognito_mode: true,
        offline: false,
        offline_timestamp: null,
        ms_played: 0,
      }),
    ).toMatchObject({
      kind: "episode",
      uri: "spotify:episode:456",
      title: "Episode",
      artist: null,
      album: null,
      show: "Show",
      privateSession: true,
      offline: false,
      offlineTimestamp: null,
      msPlayed: 0,
    });
  });

  it.each([
    { ms_played: -1 },
    { ms_played: 1.5 },
    { ts: "2024-02-30T00:00:00Z" },
    { ts: "2024-01-02T03:04:05+00:00" },
    { spotify_track_uri: null },
    { spotify_episode_uri: "spotify:episode:456" },
    { spotify_track_uri: "spotify:episode:123" },
    { offline: "false" },
  ])("rejects invalid rows without exposing their contents", (changes) => {
    expect(() => normalizeEvent({ ...track, ...changes })).toThrowError(
      /^Invalid Spotify history event$/,
    );
  });
});
