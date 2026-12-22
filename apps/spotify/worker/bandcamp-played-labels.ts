import { Effect, Schema } from "effect";
import { bandcampUri } from "../../../packages/spotify-api/bandcamp";
import type { BandcampPlay } from "../../../packages/spotify-api/bandcamp";
import type { Store } from "../../../packages/spotify-api/token-store";
import { BandcampEvidence } from "../shared/bandcamp-labels";
import { labelKey } from "../shared/labels";
import { PlayedLabels, playedLabelsKey } from "../shared/played-labels";
import { bandcampLabelsKey } from "./bandcamp-labels";

export class PlayedLabelsError extends Schema.TaggedError<PlayedLabelsError>()(
  "PlayedLabelsError",
  { operation: Schema.Literals(["read", "write"]) },
) {}

const PlayedJson = Schema.fromJsonString(PlayedLabels);
const decodePlayed = Schema.decodeUnknownEffect(PlayedJson);
const encodePlayed = Schema.encodeEffect(PlayedJson);
const decodeEvidence = Schema.decodeUnknownEffect(Schema.fromJsonString(BandcampEvidence));
const failed = (operation: PlayedLabelsError["operation"]) => () =>
  new PlayedLabelsError({ operation });

const load = (store: Store, key: string) =>
  Effect.tryPromise({ try: () => store.get(key), catch: failed("read") });

const readPlayed = Effect.fn("BandcampLabels.readPlayed")(function* (store: Store) {
  const raw = yield* load(store, playedLabelsKey);
  return raw === null
    ? PlayedLabels.make({ releases: {} })
    : yield* decodePlayed(raw).pipe(Effect.mapError(failed("read")));
});

export const rememberPlayedLabel = Effect.fn("BandcampLabels.remember")(function* (
  store: Store,
  { trackId, label, title, artist, album, url }: BandcampPlay,
  now: number,
) {
  if (label === undefined) {
    return;
  }
  const { releases } = yield* readPlayed(store);
  const uri = bandcampUri(trackId);
  const known = releases[uri];
  if (known && known.url === url && known.label === (label?.name ?? null)) {
    return;
  }
  const next = PlayedLabels.make({
    releases: {
      ...releases,
      [uri]: { label: label?.name ?? null, title, artist, album, url, checked: now },
    },
  });
  const encoded = yield* encodePlayed(next).pipe(Effect.mapError(failed("write")));
  yield* Effect.tryPromise({
    try: () => store.put(playedLabelsKey, encoded),
    catch: failed("write"),
  });
});

type Credited = {
  readonly uri: string;
  readonly label: string;
  readonly artist: string;
  readonly album: string;
};

const creditedPlays = Effect.fn("BandcampLabels.creditedPlays")(function* (store: Store) {
  const [{ releases }, raw] = yield* Effect.all(
    [readPlayed(store), load(store, bandcampLabelsKey)],
    { concurrency: "unbounded" },
  );
  const evidence: (typeof BandcampEvidence.Type)["rows"] =
    raw === null ? [] : (yield* decodeEvidence(raw).pipe(Effect.mapError(failed("read")))).rows;
  const reviewed = new Map(evidence.map((row) => [row.url, row.label]));
  return Object.entries(releases).flatMap(([uri, release]) => {
    const label = release.label ?? reviewed.get(release.url);
    return label ? [{ ...release, uri, label }] : [];
  });
});

const quietly = <R>(work: Effect.Effect<ReadonlyArray<Credited>, PlayedLabelsError, R>) =>
  work.pipe(
    Effect.catchTag("PlayedLabelsError", () =>
      Effect.logWarning("Bandcamp play labels could not be read").pipe(
        Effect.map((): ReadonlyArray<Credited> => []),
      ),
    ),
  );

export const playedLabels = Effect.fn("BandcampLabels.played")(function* (
  store: Store,
  uris: ReadonlyArray<string | null>,
) {
  if (!uris.some((uri) => uri?.startsWith("bandcamp:"))) {
    return new Map<string, string>();
  }
  const credited = yield* creditedPlays(store).pipe(quietly);
  return new Map(credited.map(({ uri, label }) => [uri, label]));
});

export async function playedLabelItems(
  store: Store,
  library: ReadonlyArray<{ readonly label: string }>,
) {
  const known = new Set(library.map(({ label }) => labelKey(label)));
  const credited = await Effect.runPromise(creditedPlays(store).pipe(quietly));
  return credited.filter(({ label }) => known.has(labelKey(label)));
}
