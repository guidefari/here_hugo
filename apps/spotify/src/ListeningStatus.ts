import { Room, Message } from "./room";
import type { Model } from "./room";

const stamp = (value: number) =>
  new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export const ListeningStatus = Room.fragment((h, m: typeof Model.Type) => {
  const health = m.listening?.health;
  const last = health?.lastSuccessAt ?? null;
  const delayed = m.listening !== null && (last === null || Date.now() - last >= 900_000);
  return h.div.class("listening-status").children(
    m.listeningError
      ? h.div
          .class("listening-notice")
          .attr("role", "alert")
          .children(
            h.p.children(
              m.listening
                ? "Couldn’t update plays. Showing the last loaded results."
                : "Recent plays couldn’t load.",
            ),
            h.button
              .on("click", Message.RetryListening())
              .disabled(m.listeningLoading)
              .children("Retry"),
          )
      : null,
    delayed
      ? h.p
          .class("sync-status")
          .attr("role", "status")
          .children(
            last === null
              ? "Waiting for the first Spotify sync."
              : `Collection delayed. Last sync ${stamp(last)}.`,
          )
      : null,
    health?.coverageWarningAt
      ? h.p
          .class("coverage-warning")
          .children("Some plays may be missing after an interruption in collection.")
      : null,
  );
});
