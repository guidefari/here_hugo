import { Effect, Layer, Schema } from "effect";
import { HistoryBatch, HistoryFailure, HistorySource } from "./history";
import { historySession } from "./token-store";
import type { Store } from "./token-store";
import type { ObservedTrack } from "./comma-artists";
import { recentPlays } from "./spotify";
import { spotifyBackgroundClient } from "./background-client";

export function spotifyHistory(store: Store, onTrack?: (track: ObservedTrack) => void) {
  return Layer.succeed(
    HistorySource,
    HistorySource.of({
      read: (after) =>
        Effect.gen(function* () {
          const connection = yield* Effect.tryPromise({
            try: () => historySession(store),
            catch: () => new HistoryFailure({ kind: "storage" }),
          });
          if (!connection) {
            return yield* Effect.fail(new HistoryFailure({ kind: "consent-required" }));
          }
          const plays = yield* Effect.tryPromise({
            try: (signal) =>
              recentPlays(
                {
                  ...connection.session,
                  httpClientLayer: spotifyBackgroundClient(store),
                  retry: { maxRetries: 0 },
                },
                after,
                { signal, ...(onTrack && { onTrack }) },
              ),
            catch: () => new HistoryFailure({ kind: "provider" }),
          });
          return yield* Schema.decodeUnknownEffect(HistoryBatch)({
            accountId: connection.accountId,
            plays,
          }).pipe(Effect.mapError(() => new HistoryFailure({ kind: "provider" })));
        }),
    }),
  );
}
