import type { musicJob } from "@here/telemetry/music";
import { rememberCommaArtists } from "../../../packages/spotify-api/comma-artists";
import type { ObservedTrack } from "../../../packages/spotify-api/comma-artists";
import { nowPlaying } from "../../../packages/spotify-api/spotify";
import { playbackSession } from "../../../packages/spotify-api/token-store";
import type { Store } from "../../../packages/spotify-api/token-store";
export type { Store } from "../../../packages/spotify-api/token-store";

type Job = ReturnType<typeof musicJob>;
export async function poll(store: Store, read = nowPlaying, job?: Job) {
  const session = await playbackSession(store);
  const observed = Date.now();
  job?.mark("playback");
  const observedTracks: Array<ObservedTrack> = [];
  const current = await read(session, (track) => observedTracks.push(track)).catch(() => null);
  if (current) {
    job?.mark("snapshot");
  }
  const visible =
    current?.state === "playing" && current.track
      ? { state: "playing", track: current.track, service: "Spotify" }
      : { state: "idle", track: null };
  await store.put("playback", JSON.stringify({ ...visible, observed }), { expirationTtl: 90 });
  await rememberCommaArtists(store, observedTracks);
  if (!current) {
    throw new Error("Spotify playback unavailable");
  }
}
