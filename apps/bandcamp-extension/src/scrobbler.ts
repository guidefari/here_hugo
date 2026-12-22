import { Context, Effect, Layer, Schema, Semaphore } from "effect";
import { bandcampArtwork, BandcampPlay } from "../../../packages/spotify-api/bandcamp";
import { Access } from "./access";
import { counts, countsAt } from "./listening";
import { NowPlaying } from "./now-playing";
import { Room } from "./room";
import { room as roomOrigin } from "./settings";
import { Listened, LiveStore, SavedStore } from "./state";
import type { Live, Pending } from "./state";

export const Heard = Schema.Struct({
  type: Schema.Literal("listening-room:bandcamp"),
  ...Listened.fields,
  playing: Schema.Boolean,
});
type Heard = typeof Heard.Type;

export type View = {
  readonly phase: "new" | "connected" | "signed-out";
  readonly enabled: boolean;
  readonly tested: boolean;
  readonly waiting: number;
  readonly refused: number;
  readonly listen: {
    readonly title: string | null;
    readonly artist: string | null;
    readonly cover: string | null;
    readonly listenedMs: number;
    readonly durationMs: number;
    readonly countsAtMs: number | null;
    readonly counted: boolean;
    readonly skipped: boolean;
    readonly playing: boolean;
  } | null;
};

const remembered = 50;
const lastFew = <A>(record: Readonly<Record<string, A>>) =>
  Object.fromEntries(Object.entries(record).slice(-remembered));

const coverOf = (artId: string | null | undefined) =>
  artId
    ? `${roomOrigin}/api/covers/image?src=${encodeURIComponent(bandcampArtwork(artId))}&size=300`
    : null;

const isFinished = (heard: Heard, sentMs: number | undefined) =>
  sentMs === undefined || (!heard.playing && heard.listenedMs > sentMs);

const listenView = ({ listen, skipped, sent }: Live): View["listen"] =>
  listen && {
    title: listen.track?.title ?? null,
    artist: listen.track?.artist ?? null,
    cover: coverOf(listen.track?.artId),
    listenedMs: listen.listenedMs,
    durationMs: listen.durationMs,
    countsAtMs: countsAt(listen.durationMs),
    counted: sent[listen.id] !== undefined,
    skipped: skipped.includes(listen.id),
    playing: listen.playing,
  };

const make = Effect.gen(function* () {
  const saved = yield* SavedStore;
  const live = yield* LiveStore;
  const access = yield* Access;
  const room = yield* Room;
  const nowPlaying = yield* NowPlaying;
  const sending = yield* Semaphore.make(1);

  const trackFor = Effect.fn("Scrobbler.trackFor")(function* (trackId: string, durationMs: number) {
    const known = (yield* live.read).tracks[trackId];
    if (known) {
      return known;
    }
    const track = yield* room
      .lookup(trackId, durationMs)
      .pipe(Effect.catchTag("TrackUnknown", () => Effect.succeed(null)));
    if (track) {
      yield* live.update((state) => ({
        ...state,
        tracks: lastFew({ ...state.tracks, [trackId]: track }),
      }));
    }
    return track;
  });

  const settle = (play: Pending, refused: number) =>
    saved.update((state) => ({
      ...state,
      refused: state.refused + refused,
      outbox: state.outbox.filter(
        (item) => item.id !== play.id || item.listenedMs > play.listenedMs,
      ),
    }));

  const sendOne = Effect.fn("Scrobbler.sendOne")(function* (item: Pending) {
    const track = item.track ?? (yield* trackFor(item.trackId, item.durationMs));
    if (!track) {
      return;
    }
    const play = BandcampPlay.make({
      ...track,
      durationMs: item.durationMs,
      startedAt: item.startedAt,
      listenedMs: item.listenedMs,
    });
    yield* room.submit(play).pipe(
      Effect.andThen(settle(item, 0)),
      Effect.catchTag("PlayRefused", () => settle(item, 1)),
    );
  });

  const flush = Effect.fn("Scrobbler.flush")(
    function* () {
      const { outbox, phase } = yield* saved.read;
      if (phase === "connected") {
        yield* Effect.forEach(outbox, sendOne, { discard: true });
      }
    },
    sending.withPermits(1),
    Effect.catchTags({
      AccessOffline: () => Effect.void,
      SignInNeeded: () => Effect.void,
      SignInFailed: () => Effect.void,
    }),
  );

  const check = Effect.fn("Scrobbler.check")(
    function* () {
      yield* room.check();
      yield* saved.update((state) => ({ ...state, tested: true }));
    },
    Effect.catchTags({
      AccessOffline: () => Effect.void,
      SignInNeeded: () => Effect.void,
      SignInFailed: () => Effect.void,
      PlayRefused: () => Effect.void,
    }),
  );

  const count = Effect.fn("Scrobbler.count")(function* (heard: Heard) {
    const state = yield* saved.read;
    if (state.phase === "new") {
      return;
    }
    if (!state.enabled) {
      yield* skipId(heard.id);
      return;
    }
    if ((yield* live.read).skipped.includes(heard.id)) {
      return;
    }
    const { type: _, playing, ...listened } = heard;
    const track = yield* trackFor(heard.trackId, heard.durationMs);
    const { sent } = yield* live.update((now) => ({
      ...now,
      listen: { ...listened, track, playing },
    }));
    if (!state.tested && track) {
      yield* check();
    }
    if (!counts(heard) || !isFinished(heard, sent[heard.id])) {
      return;
    }
    yield* saved.update((now) => ({
      ...now,
      outbox: [...now.outbox.filter((item) => item.id !== heard.id), { ...listened, track }],
    }));
    yield* live.update((now) => ({
      ...now,
      sent: lastFew({ ...now.sent, [heard.id]: heard.listenedMs }),
    }));
    yield* flush();
  });

  const hear = Effect.fn("Scrobbler.hear")(function* (heard: Heard) {
    yield* count(heard);
    yield* heard.playing ? nowPlaying.show(heard.id) : nowPlaying.stop(heard.id);
  });

  const skipId = (id: string) =>
    live.update((state) =>
      state.skipped.includes(id)
        ? state
        : { ...state, skipped: [...state.skipped, id].slice(-remembered) },
    );

  const skip = Effect.fn("Scrobbler.skip")(function* () {
    const { listen } = yield* live.read;
    if (listen) {
      yield* skipId(listen.id);
      yield* nowPlaying.clear();
    }
  });

  const setEnabled = Effect.fn("Scrobbler.setEnabled")(function* (enabled: boolean) {
    yield* saved.update((state) => ({ ...state, enabled }));
    if (!enabled) {
      yield* skip();
      yield* live.update((state) => ({ ...state, listen: null }));
      yield* nowPlaying.clear();
    }
  });

  const connect = Effect.fn("Scrobbler.connect")(function* () {
    yield* access.connect();
    yield* flush();
  });

  const view = Effect.fn("Scrobbler.view")(function* () {
    const { phase, enabled, tested, outbox, refused } = yield* saved.read;
    return {
      phase,
      enabled,
      tested,
      waiting: outbox.length,
      refused,
      listen: listenView(yield* live.read),
    } satisfies View;
  });

  return { hear, flush, skip, setEnabled, connect, view };
});

export class Scrobbler extends Context.Service<Scrobbler, Effect.Success<typeof make>>()(
  "bandcamp/Scrobbler",
) {
  static readonly layer = Layer.effect(Scrobbler, make);
}
