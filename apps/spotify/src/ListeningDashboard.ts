import { Room, Message } from "./room";
import type { Model } from "./room";
import { RecentList } from "./ListeningParts";
import { ListeningStatus } from "./ListeningStatus";
import { ListeningControls } from "./ListeningControls";
import { recentFeed } from "./recent-feed";
import { Rotation, Stand } from "./NowSpinning";

export const RecentView = Room.fragment((h, m: typeof Model.Type) => {
  const page = m.listening;
  const observations = Object.values(m.appleSeen).flat();
  const rows = page ? recentFeed(page, observations) : [];
  return h.main
    .id("main")
    .attr("tabindex", "-1")
    .class("listening-home")
    .children(
      h.h1.class("visually-hidden").children("Listening"),
      h.div.class("counter").children(Stand(h, { m, rows }), Rotation(h, m)),
      h.div
        .class("bin-head")
        .children(h.p.class("bin-title").children("Just played"), ListeningControls(h, m)),
      ListeningStatus(h, m),
      m.listeningLoading && !page
        ? h.p.class("listening-loading").attr("role", "status").children("Loading plays…")
        : null,
      page && !rows.length && !m.listeningLoading
        ? h.p.class("listening-empty").children("No plays recorded yet.")
        : null,
      page && rows.length
        ? h.div.class("log-page").children(
            RecentList(h, rows, m.creditNames),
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
