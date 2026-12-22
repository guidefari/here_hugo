import { advance, counts, trackIdOf } from "./listening";
import type { Listen, Moment } from "./listening";
import { reportType } from "./report";
import type { Report } from "./report";

const reportEveryMs = 3000;
const watched = new WeakSet<HTMLMediaElement>();

function watch(media: HTMLMediaElement) {
  if (watched.has(media)) {
    return;
  }
  watched.add(media);
  let listen: Listen | null = null;
  let reportedMs = 0;

  const moment = (): Moment => ({
    mediaMs: media.currentTime * 1000,
    clockMs: performance.now(),
    audible: !media.muted && media.volume > 0,
  });

  const report = (playing: boolean) => {
    if (!listen) {
      return;
    }
    reportedMs = listen.listenedMs;
    window.postMessage(
      {
        type: reportType,
        id: listen.id,
        trackId: listen.trackId,
        startedAt: listen.startedAt,
        durationMs: Math.round(listen.durationMs),
        listenedMs: Math.round(listen.listenedMs),
        playing,
      } satisfies Report,
      window.location.origin,
    );
  };

  const finish = () => {
    report(false);
    listen = null;
  };

  const current = () => {
    const trackId = trackIdOf(media.currentSrc || media.src);
    if (listen && listen.trackId !== trackId) {
      finish();
    }
    if (!trackId || !Number.isFinite(media.duration) || media.duration <= 0) {
      return null;
    }
    if (!listen) {
      reportedMs = 0;
      listen = {
        id: crypto.randomUUID(),
        trackId,
        startedAt: Date.now(),
        durationMs: media.duration * 1000,
        listenedMs: 0,
        last: moment(),
      };
      report(true);
    }
    return listen;
  };

  const progress = () => {
    if (media.paused || media.seeking) {
      return;
    }
    const before = current();
    if (!before) {
      return;
    }
    listen = advance(before, moment());
    if (listen.listenedMs - reportedMs >= reportEveryMs || (counts(listen) && !counts(before))) {
      report(true);
    }
  };

  const resync = () => {
    if (listen) {
      listen = { ...listen, last: moment() };
    }
  };

  media.addEventListener("timeupdate", progress);
  media.addEventListener("seeking", resync);
  media.addEventListener("seeked", resync);
  media.addEventListener("playing", resync);
  media.addEventListener("pause", () => report(false));
  media.addEventListener("ended", finish);
  media.addEventListener("emptied", finish);
  window.addEventListener("pagehide", () => report(false));
}

const native: TypedPropertyDescriptor<HTMLMediaElement["play"]> | undefined =
  Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "play");
const play = native?.value;
if (play) {
  HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
    watch(this);
    return play.call(this);
  };
}
