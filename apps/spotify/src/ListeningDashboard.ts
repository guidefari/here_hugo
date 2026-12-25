import { Room, Message } from "./room";
import type { Model } from "./room";
import { RecentList } from "./ListeningParts";
import { Notice, ShowMore } from "./Notice";
import { ListeningStatus } from "./ListeningStatus";
import { ListeningControls } from "./ListeningControls";
import { ownerPlayback } from "./OwnerPlayerControls";
import { recentFeed } from "./recent-feed";
import { RecentlySaved } from "./RecentlySaved";
import { Forgotten } from "./Forgotten";
import { Rotation, Stand } from "./Stand";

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
      RecentlySaved(h, m),
      Forgotten(h, m),
      h.div
        .class("bin-head")
        .children(h.p.class("bin-title").children("Just played"), ListeningControls(h, m)),
      ListeningStatus(h, m),
      m.listeningLoading && !page ? Notice(h, { state: "loading", text: "Loading plays…" }) : null,
      page && !rows.length && !m.listeningLoading
        ? Notice(h, { state: "empty", text: "No plays recorded yet." })
        : null,
      page && rows.length
        ? h.div.class("log-page").children(
            RecentList(h, rows, m.creditNames, ownerPlayback(m)),
            page.nextCursor
              ? ShowMore(h, {
                  label: "Load earlier plays",
                  loading: m.listeningLoading,
                  disabled: m.listeningLoading || m.listeningError,
                  auto: true,
                  send: Message.MoreListening(),
                })
              : null,
          )
        : null,
    );
});
