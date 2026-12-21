import { Room } from "./room";
import type { Model } from "./room";
import { stamp } from "./ListeningStatus";

const clockText = (last: number | null, delayed: boolean) => {
  if (last === null) {
    return "Waiting for the first Spotify sync.";
  }
  return delayed ? `Last update ${stamp(last)}` : `Log current. Last sync ${stamp(last)}.`;
};

export const LogClock = Room.fragment((h, m: typeof Model.Type) => {
  const listening = m.listening;
  if (!listening) {
    return m.listeningError ? h.p.class("log-clock").children("Log status unavailable.") : null;
  }
  const last = listening.health.lastSuccessAt ?? null;
  const delayed = last === null || Date.now() - last >= 900_000;
  if (!delayed || m.view === "recent") {
    return null;
  }
  return h.p
    .class("log-clock is-delayed")
    .attr("role", "status")
    .children(h.strong.children("Sync delayed"), clockText(last, delayed));
});
