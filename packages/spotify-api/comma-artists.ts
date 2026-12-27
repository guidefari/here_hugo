import { Effect, Schema } from "effect";
import type { Store } from "./token-store";

export const commaArtistsKey = "spotify:comma-artists:v1";
const SeenTrack = Schema.Struct({
  uri: Schema.String,
  artist: Schema.String,
  album: Schema.String,
});
export const CommaArtists = Schema.Struct({
  names: Schema.Array(
    Schema.Struct({ name: Schema.NonEmptyString, tracks: Schema.Array(SeenTrack) }),
  ),
});
export const decodeCommaArtists = Schema.decodeUnknownEffect(Schema.fromJsonString(CommaArtists));
export type ObservedTrack = typeof SeenTrack.Type & { readonly artists: ReadonlyArray<string> };
const nameLimit = 5000;
const trackLimit = 5;

function merge(known: typeof CommaArtists.Type.names, observed: ReadonlyArray<ObservedTrack>) {
  const names = new Map(known.map(({ name, tracks }) => [name, tracks]));
  let changed = false;
  for (const { uri, artist, album, artists } of observed) {
    for (const name of artists.filter((credit) => credit.includes(", "))) {
      const tracks = names.get(name) ?? [];
      if (tracks.length < trackLimit && !tracks.some((track) => track.uri === uri)) {
        names.set(name, [...tracks, { uri, artist, album }]);
        changed = true;
      }
    }
  }
  return changed
    ? Array.from(names, ([name, tracks]) => ({ name, tracks })).slice(-nameLimit)
    : null;
}

export function leadCredit(artist: string, commaNames: ReadonlyArray<string>) {
  const whole = commaNames
    .filter((name) => `${artist}, `.startsWith(`${name}, `))
    .sort((a, b) => b.length - a.length)[0];
  return whole ?? artist.split(", ")[0] ?? artist;
}

export function readCommaNames(store: Pick<Store, "get">) {
  return Effect.tryPromise(() => store.get(commaArtistsKey)).pipe(
    Effect.flatMap((raw) =>
      raw === null ? Effect.succeed({ names: [] }) : decodeCommaArtists(raw),
    ),
    Effect.map(({ names }) => names.map(({ name }) => name)),
    Effect.catch(() => Effect.succeed([])),
  );
}

export function rememberCommaArtists(store: Store, observed: ReadonlyArray<ObservedTrack>) {
  if (!observed.some(({ artists }) => artists.some((name) => name.includes(", ")))) {
    return Promise.resolve();
  }
  return Effect.gen(function* () {
    const raw = yield* Effect.tryPromise(() => store.get(commaArtistsKey));
    const names = merge(raw === null ? [] : (yield* decodeCommaArtists(raw)).names, observed);
    if (names) {
      yield* Effect.tryPromise(() => store.put(commaArtistsKey, JSON.stringify({ names })));
    }
  }).pipe(
    Effect.catch(() => Effect.logWarning("Comma artist names were not saved")),
    Effect.runPromise,
  );
}
