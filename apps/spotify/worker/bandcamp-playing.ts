import { Effect, Option, Schema } from "effect";
import { bandcampArtwork, BandcampNowPlaying } from "../../../packages/spotify-api/bandcamp";
import type { BandcampTrack } from "../../../packages/spotify-api/bandcamp";
import type { Store } from "../../../packages/spotify-api/token-store";

const key = "playback:bandcamp";
const staleAfterMs = 150_000;

export class PlaybackStoreError extends Schema.TaggedError<PlaybackStoreError>()(
  "PlaybackStoreError",
  {},
) {}

const Saved = Schema.Struct({ playing: BandcampNowPlaying, observed: Schema.Finite });
const SavedJson = Schema.fromJsonString(Saved);
const decodeSaved = Schema.decodeUnknownOption(SavedJson);
const encodeSaved = Schema.encodeSync(SavedJson);

export const saveBandcampPlaying = Effect.fn("Bandcamp.savePlaying")(
  (store: Store, playing: BandcampNowPlaying, now: number) =>
    Effect.tryPromise({
      try: () =>
        store.put(key, encodeSaved({ playing, observed: now }), {
          expirationTtl: staleAfterMs / 1000,
        }),
      catch: () => new PlaybackStoreError(),
    }),
);

const publicTrack = ({ title, artist, album, url, artId }: BandcampTrack) => ({
  title,
  artist,
  album,
  url,
  artwork: artId === null ? null : bandcampArtwork(artId),
});

const readBandcampPlaying = async (store: Store, now: number) => {
  const raw = await store.get(key).catch(() => null);
  const saved = raw === null ? undefined : Option.getOrUndefined(decodeSaved(raw));
  return saved && saved.playing.state === "playing" && saved.observed > now - staleAfterMs
    ? saved.playing
    : null;
};

interface Spotify<T> {
  readonly current: T;
  readonly playing: boolean;
  readonly since: number | undefined;
}

export async function latestPlayback<T>(store: Store, spotify: Spotify<T>, now: number) {
  const bandcamp = await readBandcampPlaying(store, now);
  if (!bandcamp || (spotify.playing && (spotify.since ?? 0) > bandcamp.since)) {
    return spotify.current;
  }
  return {
    service: "Bandcamp" as const,
    state: "playing" as const,
    track: publicTrack(bandcamp.track),
  };
}
