import { Room, Message } from "./room";
import type { Model } from "./room";

export const stamp = (value: number) =>
  new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export const ListeningStatus = Room.fragment((h, m: typeof Model.Type) => {
  const health = m.listening?.health;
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
    health?.coverageWarningAt
      ? h.p
          .class("coverage-warning")
          .children("Some plays may be missing after an interruption in collection.")
      : null,
  );
});
