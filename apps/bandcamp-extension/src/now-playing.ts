import { Context, Effect, Layer, Semaphore } from "effect";
import { Room } from "./room";
import { LiveStore, SavedStore } from "./state";

const repeatEveryMs = 60_000;
const forgottenAfterMs = 150_000;
const graceMs = 5000;

const make = Effect.gen(function* () {
  const live = yield* LiveStore;
  const saved = yield* SavedStore;
  const room = yield* Room;
  const announcing = yield* Semaphore.make(1);

  const quietly = Effect.catchTags({
    AccessOffline: () => Effect.void,
    SignInNeeded: () => Effect.void,
    SignInFailed: () => Effect.void,
    PlayRefused: () => Effect.void,
  });

  const show = Effect.fn("NowPlaying.show")(
    function* (id: string) {
      const { listen, skipped, shown } = yield* live.read;
      const { enabled, phase } = yield* saved.read;
      if (phase !== "connected" || !enabled || skipped.includes(id)) {
        return;
      }
      if (listen?.id !== id || !listen.track || listen.listenedMs === 0) {
        return;
      }
      const now = Date.now();
      const current = shown && now - shown.sentAt < forgottenAfterMs ? shown : null;
      if (current && current.id !== id && current.startedAt > listen.startedAt) {
        return;
      }
      const since = current?.since ?? now;
      const due = current?.id !== id || now - current.sentAt >= repeatEveryMs;
      yield* live.update((state) => ({
        ...state,
        shown: {
          id,
          startedAt: listen.startedAt,
          since,
          sentAt: due ? now : current.sentAt,
          stoppingAt: null,
        },
      }));
      if (due) {
        yield* room.announce({ state: "playing", since, track: listen.track });
      }
    },
    announcing.withPermits(1),
    quietly,
  );

  const clear = Effect.fn("NowPlaying.clear")(
    function* (stoppingAt: number | null) {
      const { shown } = yield* live.read;
      if (!shown || (stoppingAt !== null && shown.stoppingAt !== stoppingAt)) {
        return;
      }
      yield* live.update((state) => ({ ...state, shown: null }));
      yield* room.announce({ state: "stopped" });
    },
    announcing.withPermits(1),
    quietly,
  );

  // The next track usually follows at once, so a stop is only announced if nothing does.
  const stop = Effect.fn("NowPlaying.stop")(function* (id: string) {
    const stoppingAt = Date.now();
    const { shown } = yield* live.update((state) =>
      state.shown?.id === id ? { ...state, shown: { ...state.shown, stoppingAt } } : state,
    );
    if (shown?.id === id) {
      yield* Effect.sleep(graceMs);
      yield* clear(stoppingAt);
    }
  });

  return { show, stop, clear: () => clear(null) };
});

export class NowPlaying extends Context.Service<NowPlaying, Effect.Success<typeof make>>()(
  "bandcamp/NowPlaying",
) {
  static readonly layer = Layer.effect(NowPlaying, make);
}
