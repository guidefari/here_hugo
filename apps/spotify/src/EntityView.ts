import { Room, Message, number } from "./room";
import type { Model } from "./room";
import { AlbumGrid, RankList } from "./ListeningParts";
import { ListeningStatus } from "./ListeningStatus";
import { meta } from "./counts";
import { Notice, ShowMore } from "./Notice";
import { ownerPlayback } from "./OwnerPlayerControls";
import { PageHeader } from "./PageHeader";
import { MonthNav } from "./MonthNav";
import { monthLabel } from "./route";

const titles = { artists: "Artists", albums: "Albums", tracks: "Tracks" } as const;
const nouns = { artists: "artist credits", albums: "albums", tracks: "tracks" } as const;

export const EntityView = Room.fragment((h, m: typeof Model.Type) => {
  const kind = m.view === "artists" || m.view === "albums" || m.view === "tracks" ? m.view : null;
  const page = m.entities;
  if (!kind) {
    return h.div();
  }
  const items = page?.kind === kind && page.month === m.month ? page : null;
  return h.main
    .id("main")
    .attr("tabindex", "-1")
    .class("listening-home entity-view")
    .children(
      PageHeader(h, {
        title: titles[kind],
        meta: items
          ? meta(
              `${number(items.total)} ${nouns[kind]}`,
              `${number(items.plays)} plays in ${monthLabel(m.month)}`,
              kind === "artists" && "Grouped by artist credit",
            )
          : null,
      }),
      MonthNav(h, { m, view: kind }),
      ListeningStatus(h, m),
      m.entitiesLoading && !items ? Notice(h, { state: "loading", text: "Loading…" }) : null,
      m.entitiesError
        ? Notice(h, {
            state: "failed",
            text: `Couldn’t load ${titles[kind].toLowerCase()}.`,
            retry: Message.RetryEntities(),
          })
        : null,
      items && items.items.length === 0
        ? Notice(h, { state: "empty", text: `No plays recorded in ${monthLabel(m.month)}.` })
        : null,
      items && items.items.length > 0
        ? h.section
            .class("entity-list")
            .attr("aria-label", titles[kind])
            .attr("aria-busy", m.entitiesLoading ? "true" : "false")
            .children(
              kind === "albums"
                ? AlbumGrid(h, {
                    items: items.items,
                    artwork: items.artwork,
                    commaNames: m.creditNames,
                    playback: ownerPlayback(m),
                  })
                : RankList(h, {
                    items: items.items,
                    artwork: items.artwork,
                    kind: kind === "tracks" ? "track" : "artist",
                    commaNames: m.creditNames,
                    playback: ownerPlayback(m),
                  }),
              items.nextCursor
                ? ShowMore(h, {
                    label: `Show more (${number(items.total - items.items.length)} remaining)`,
                    loading: m.entitiesLoading,
                    auto: !m.entitiesError,
                    send: Message.MoreEntities(),
                  })
                : null,
            )
        : null,
    );
});
