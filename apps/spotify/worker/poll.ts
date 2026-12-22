import { Option, Schema } from "effect";
import type { musicJob } from "@here/telemetry/music";
import type { HeardTrack } from "../../../packages/spotify-api/heard";
import { rememberCommaArtists } from "../../../packages/spotify-api/comma-artists";
import type { ObservedTrack } from "../../../packages/spotify-api/comma-artists";
import { spotifyBackgroundClient } from "../../../packages/spotify-api/background-client";
import { nowPlaying } from "../../../packages/spotify-api/spotify";
import { playbackSession } from "../../../packages/spotify-api/token-store";
import type { Store } from "../../../packages/spotify-api/token-store";
export type { Store } from "../../../packages/spotify-api/token-store";

const decodeSession = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ state: Schema.Literal("playing"), since: Schema.Finite })),
);

async function playingSince(store: Store, now: number) {
  const previous = await store.get("playback").catch(() => null);
  return Option.match(decodeSession(previous), {
    onNone: () => now,
    onSome: ({ since }) => since,
  });
}

type Job = ReturnType<typeof musicJob>;
export async function poll(
  store: Store,
  read = nowPlaying,
  job?: Job,
): Promise<{ readonly track: HeardTrack; readonly at: number } | null> {
  const session = {
    ...(await playbackSession(store)),
    httpClientLayer: spotifyBackgroundClient(store),
  };
  const observed = Date.now();
  job?.mark("playback");
  const observedTracks: Array<ObservedTrack> = [];
  const current = await read(session, (track) => observedTracks.push(track)).catch(() => null);
  if (current) {
    job?.mark("snapshot");
  }
  const visible =
    current?.state === "playing" && current.track
      ? {
          state: "playing",
          track: current.track,
          service: "Spotify",
          since: await playingSince(store, observed),
        }
      : { state: "idle", track: null };
  await store.put("playback", JSON.stringify({ ...visible, observed }), { expirationTtl: 90 });
  await rememberCommaArtists(store, observedTracks);
  if (!current) {
    throw new Error("Spotify playback unavailable");
  }
  const uri = observedTracks[0]?.uri;
  if (current.state !== "playing" || !current.track || !uri) {
    return null;
  }
  const { title, artist, album } = current.track;
  return { track: { uri, title, artist, album }, at: observed };
}
