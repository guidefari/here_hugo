import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Schema } from "effect";
import type { BandcampPlay } from "../../../packages/spotify-api/bandcamp";
import { readSavedBandcampAlbums } from "../../../packages/spotify-api/bandcamp-d1";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import { normalizeMusicName } from "../../../packages/spotify-api/music-matching";
import type { Store } from "../../../packages/spotify-api/token-store";
import { PlayedAlbums, playedAlbumsKey } from "../shared/bandcamp-albums";

export class PlayedAlbumsError extends Schema.TaggedError<PlayedAlbumsError>()(
  "PlayedAlbumsError",
  { operation: Schema.Literals(["read", "write"]) },
) {}

const PlayedJson = Schema.fromJsonString(PlayedAlbums);
const decodePlayed = Schema.decodeUnknownEffect(PlayedJson);
const encodePlayed = Schema.encodeEffect(PlayedJson);
const failed = (operation: PlayedAlbumsError["operation"]) => () =>
  new PlayedAlbumsError({ operation });

const readPlayed = Effect.fn("BandcampAlbums.readPlayed")(function* (store: Store) {
  const raw = yield* Effect.tryPromise({
    try: () => store.get(playedAlbumsKey),
    catch: failed("read"),
  });
  return raw === null
    ? PlayedAlbums.make({ albums: {} })
    : yield* decodePlayed(raw).pipe(Effect.mapError(failed("read")));
});

export const rememberPlayedAlbum = Effect.fn("BandcampAlbums.remember")(function* (
  store: Store,
  { album: title, albumUrl, artist }: BandcampPlay,
) {
  if (albumUrl === undefined || !title) {
    return;
  }
  const { albums } = yield* readPlayed(store);
  const known = albums[albumUrl];
  if (known && known.title === title && known.artist === artist) {
    return;
  }
  const encoded = yield* encodePlayed(
    PlayedAlbums.make({ albums: { ...albums, [albumUrl]: { title, artist } } }),
  ).pipe(Effect.mapError(failed("write")));
  yield* Effect.tryPromise({
    try: () => store.put(playedAlbumsKey, encoded),
    catch: failed("write"),
  });
});

const sharesArtist = (credit: string, names: ReadonlyArray<string>) => {
  const whole = ` ${normalizeMusicName(credit)} `;
  return names.some((name) => {
    const wanted = ` ${normalizeMusicName(name)} `;
    return wanted.trim() && whole.trim() && (whole.includes(wanted) || wanted.includes(whole));
  });
};

type Wanted = {
  readonly title: string;
  readonly artists: ReadonlyArray<string>;
  readonly hidden: typeof ListeningVisibility.Type;
};

export const bandcampAlbumUrl = Effect.fn("BandcampAlbums.url")(function* (
  store: Store,
  binding: D1Database | undefined,
  { title, artists, hidden }: Wanted,
) {
  const [played, saved] = yield* Effect.all(
    [
      readPlayed(store).pipe(
        Effect.map(({ albums }) =>
          Object.entries(albums).map(([url, album]) => ({ ...album, url })),
        ),
        Effect.catchTag("PlayedAlbumsError", () =>
          Effect.logWarning("Played Bandcamp albums could not be read").pipe(Effect.as([])),
        ),
      ),
      binding
        ? readSavedBandcampAlbums(binding).pipe(
            Effect.catchTag("BandcampStorageError", () =>
              Effect.logWarning("Saved Bandcamp albums could not be read").pipe(Effect.as([])),
            ),
          )
        : Effect.succeed([]),
    ],
    { concurrency: "unbounded" },
  );
  const wanted = normalizeMusicName(title);
  const match = [...played, ...saved].find(
    (album) =>
      wanted !== "" &&
      normalizeMusicName(album.title) === wanted &&
      sharesArtist(album.artist, artists) &&
      !hidden.artists.includes(album.artist) &&
      !hidden.albums.some((item) => item.artist === album.artist && item.album === album.title),
  );
  return match?.url ?? null;
});
