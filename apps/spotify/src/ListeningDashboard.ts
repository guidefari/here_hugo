import { Room, Message } from "./room";
import type { Model } from "./room";
import { RecentList } from "./ListeningParts";
import { ListeningStatus } from "./ListeningStatus";

export const RecentView = Room.fragment((h, m: typeof Model.Type) => {
  const page = m.listening;
  const hasRows = page !== null && (page.recent.length > 0 || (page.apple?.songs.length ?? 0) > 0);
  return h.main.class("listening-home").children(
    h.div.class("view-heading").children(h.h1.children("Recent")),
    ListeningStatus(h, m),
    m.listeningLoading && !page
      ? h.p.class("listening-loading").attr("role", "status").children("Loading plays…")
      : null,
    page && !hasRows && !m.listeningLoading
      ? h.p.class("listening-empty").children("No plays recorded yet.")
      : null,
    page && hasRows
      ? h.section
          .class("listening-recent")
          .attr("aria-label", "Recent plays")
          .children(
            RecentList(h, page),
            page.nextCursor
              ? h.button
                  .class("more-listening")
                  .attr("data-auto-load", "true")
                  .disabled(m.listeningLoading || m.listeningError)
                  .on("click", Message.MoreListening())
                  .children(m.listeningLoading ? "Loading…" : "Load earlier plays")
              : null,
          )
      : null,
  );
});
