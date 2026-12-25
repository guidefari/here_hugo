import { Effect, Layer, Match } from "effect";
import { musicJob } from "@here/telemetry/music";
import type { D1Database } from "@cloudflare/workers-types";
import { rememberCommaArtists } from "../../../packages/spotify-api/comma-artists";
import type { ObservedTrack } from "../../../packages/spotify-api/comma-artists";
import { collectHistory } from "../../../packages/spotify-api/history";
import { historyStore } from "../../../packages/spotify-api/history-d1";
import { recordHeard } from "../../../packages/spotify-api/heard";
import { spotifyHistory } from "../../../packages/spotify-api/history-spotify";
import { pollApple } from "./apple";
import { pollAppleLibrary } from "./apple-sync";
import { pollEvidence } from "./evidence";
import { collectLikes } from "./likes";
import { collectSavedAlbums } from "./albums";
import { collectPlaylists } from "./playlists";
import { collectLabels } from "./label-sync";
import { enrichLabels } from "./label-facts";
import { playedLabelItems } from "./bandcamp-played-labels";
import { countLabelPlays } from "./label-plays";
import { labelCandidates, labelItems } from "./record-labels";
import { backfillCovers } from "./cover-backfill";
import type { CoverBucket } from "./covers";
import { findForgottenAlbums } from "./forgotten";
import { cleanupListener } from "./listener";
import type { ListenerEnv } from "./listener/config";
import { shareBlocks } from "./monitor/blocks";
import { reporter } from "./monitor/collectors";
import { poll } from "./poll";
import type { Store } from "./poll";
import { spotifyCooling } from "../../../packages/spotify-api/cooldown";
import { invalidateHotKey } from "./hot-cache";

interface Collectors extends ListenerEnv {
  readonly CURRENT: Store;
  readonly MONITOR?: Pick<Store, "put">;
  readonly HISTORY?: D1Database;
  readonly COVERS?: CoverBucket;
}

const warn = (message: string) => () => Effect.runPromise(Effect.logWarning(message));

async function pollHistory(store: Store, db: D1Database) {
  if (await spotifyCooling(store, "history", Date.now())) {
    return;
  }
  const history = musicJob("spotify.history", "history");
  const observed: Array<ObservedTrack> = [];
  const source = spotifyHistory(store, (track) => observed.push(track));
  const result = await collectHistory({ id: crypto.randomUUID(), now: Date.now }).pipe(
    Effect.provide(Layer.merge(historyStore(db), source)),
    Effect.catchTag("HistoryFailure", (failure) =>
      Effect.logWarning("Spotify history collection needs attention").pipe(
        Effect.annotateLogs({ kind: failure.kind }),
        Effect.as({ status: "failed", reason: failure.kind } satisfies {
          status: "failed";
          reason: typeof failure.kind;
        }),
      ),
    ),
    Effect.runPromise,
  );
  await rememberCommaArtists(store, observed);
  const sent = await Match.value(result).pipe(
    Match.discriminatorsExhaustive("status")({
      busy: () => true,
      collected: () => history.finish(true),
      failed: ({ reason }) => history.finish(false, reason),
    }),
  );
  if (!sent) {
    await Effect.runPromise(Effect.logWarning("History telemetry delivery failed"));
  }
}

export async function scheduled(
  { scheduledTime: now }: { readonly scheduledTime: number },
  env: Collectors,
) {
  const baseStore: Store = {
    get: (key) => env.CURRENT.get(key),
    put: async (key, value, options) => {
      invalidateHotKey(key);
      await env.CURRENT.put(key, value, options);
    },
  };
  const store: Store =
    typeof env.CURRENT.delete === "function"
      ? {
          ...baseStore,
          delete: async (key) => {
            invalidateHotKey(key);
            await env.CURRENT.delete?.(key);
          },
        }
      : baseStore;
  const { HISTORY: db } = env;
  const report = reporter(env.MONITOR, now);
  const minute = Math.floor(now / 60_000);
  const everyFiveMinutes = new Map<number, () => Promise<void>>([
    [1, () => pollAppleLibrary(store, now, report).catch(warn("Apple library sync failed"))],
    [
      2,
      async () => {
        await collectLabels(store, now).catch(warn("Label collection unavailable"));
        const library = await labelItems(store, db).catch(() => null);
        if (!library) {
          return;
        }
        await enrichLabels(store, labelCandidates(library.items), now).catch(
          warn("Label facts unavailable"),
        );
        const played = await playedLabelItems(store, library.items);
        await countLabelPlays(store, db, [...library.items, ...played], now).catch(
          warn("Label plays unavailable"),
        );
      },
    ],
    [
      4,
      async () => {
        await shareBlocks(store, env.MONITOR, now);
        await pollEvidence(store, now, report).catch(warn("Listening evidence unavailable"));
        if (db) {
          await findForgottenAlbums(store, db, now).catch(warn("Forgotten albums unavailable"));
        }
      },
    ],
  ]);
  if (db) {
    everyFiveMinutes.set(0, () => pollHistory(store, db));
    if (minute % 30 === 3) {
      everyFiveMinutes.set(3, () =>
        collectLikes(store, db, now, report).catch(warn("Spotify Liked Songs sync failed")),
      );
    } else if (minute % 30 === 18) {
      everyFiveMinutes.set(3, () =>
        collectSavedAlbums(store, db, now).catch(warn("Spotify Saved Albums sync failed")),
      );
    } else if (minute % 30 === 8) {
      everyFiveMinutes.set(3, () =>
        collectPlaylists(store, now).catch(warn("Spotify playlist sync failed")),
      );
    }
  }
  const job = musicJob("spotify.poll", "grant");
  let playbackOk = false;
  try {
    const heard = await poll(store, undefined, job);
    playbackOk = true;
    await report("playback");
    if (db && heard) {
      await recordHeard(db, heard.track, heard.at).catch(warn("Heard track was not saved"));
    }
  } finally {
    await job.finish(playbackOk);
    await pollApple(store, now, db, report).catch(warn("Apple recent poll failed"));
    await everyFiveMinutes.get(minute % 5)?.();
    if (env.COVERS) {
      const upstream = { fetch: (input: string, init: RequestInit) => fetch(input, init) };
      await backfillCovers(store, db, env.COVERS, upstream, now).catch(
        warn("Cover backfill unavailable"),
      );
    }
    if (env.LISTENER_STATE && minute % 60 === 17) {
      await cleanupListener(env).catch(warn("Listener session cleanup failed"));
    }
  }
}
