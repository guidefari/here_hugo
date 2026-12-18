import { Room, Message } from "./room";
import type { Model } from "./room";
import { RecentList } from "./ListeningParts";
import { ListeningStatus } from "./ListeningStatus";

export const RecentView = Room.fragment((h, m: typeof Model.Type) => {
  const page = m.listening;
  return h.main.class("listening-home").children(
    h.div.class("view-heading").children(h.h1.children("Recent")),
    ListeningStatus(h, m),
    m.listeningLoading && !page
      ? h.p.class("listening-loading").attr("role", "status").children("Loading plays…")
      : null,
    page && page.recent.length === 0 && !m.listeningLoading
      ? h.p.class("listening-empty").children("No plays recorded in the last 90 days.")
      : null,
    page && page.recent.length > 0
      ? h.section
          .class("listening-recent")
          .attr("aria-label", "Recent plays")
          .children(
            RecentList(h, page),
            page.nextCursor
              ? h.button
                  .class("more-listening")
                  .disabled(m.listeningLoading || m.listeningError)
                  .on("click", Message.MoreListening())
                  .children(m.listeningLoading ? "Loading…" : "Load earlier plays")
              : null,
          )
      : null,
  );
});
