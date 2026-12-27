import { Room } from "./room";
import type { Model } from "./room";
import { HomeListView } from "./HomeLists";
import { PlayedRail } from "./PlayedRail";
import { recentFeed } from "./recent-feed";
import { RecentlySaved } from "./RecentlySaved";
import { Forgotten } from "./Forgotten";
import { OnThisDay } from "./OnThisDay";
import { Rotation, Stand } from "./Stand";

export const RecentView = Room.fragment((h, m: typeof Model.Type) => {
  const page = m.listening;
  const observations = Object.values(m.appleSeen).flat();
  const rows = page ? recentFeed(page, observations, { paging: m.homeList === "played" }) : [];
  if (m.homeList) {
    return HomeListView(h, { m, rows });
  }
  return h.main
    .key("home")
    .id("main")
    .attr("tabindex", "-1")
    .class("listening-home is-home")
    .children(
      h.h1.class("visually-hidden").children("Listening"),
      Stand(h, { m, rows }),
      h.div
        .class("home-split")
        .children(
          PlayedRail(h, { m, rows }),
          h.div
            .class("home-walls")
            .children(
              Forgotten(h, m),
              OnThisDay(h, m, "feature"),
              Rotation(h, m),
              RecentlySaved(h, m),
            ),
        ),
    );
});
