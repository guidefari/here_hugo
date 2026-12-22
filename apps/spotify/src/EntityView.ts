import { Room, Message, number } from "./room";
import type { Model } from "./room";
import { AlbumGrid, RankList } from "./ListeningParts";
import { ListeningStatus } from "./ListeningStatus";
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
      h.div
        .class("view-heading")
        .children(
          h.h1.children(titles[kind]),
          items
            ? h.p.children(
                `${number(items.total)} ${nouns[kind]} · ${number(items.plays)} plays in ${monthLabel(m.month)}${kind === "artists" ? " · Grouped by artist credit" : ""}`,
              )
            : null,
        ),
      MonthNav(h, { m, view: kind }),
      ListeningStatus(h, m),
      m.entitiesLoading && !items
        ? h.p.class("listening-loading").attr("role", "status").children("Loading…")
        : null,
      m.entitiesError
        ? h.div
            .class("listening-notice")
            .attr("role", "alert")
            .children(
              h.p.children(`Couldn’t load ${titles[kind].toLowerCase()}.`),
              h.button.on("click", Message.RetryEntities()).children("Retry"),
            )
        : null,
      items && items.items.length === 0
        ? h.p.class("listening-empty").children(`No plays recorded in ${monthLabel(m.month)}.`)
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
                  })
                : RankList(h, {
                    items: items.items,
                    artwork: items.artwork,
                    kind: kind === "tracks" ? "track" : "artist",
                    commaNames: m.creditNames,
                  }),
              items.nextCursor
                ? h.button
                    .class("more-listening")
                    .attr("data-auto-load", m.entitiesError ? "false" : "true")
                    .disabled(m.entitiesLoading)
                    .on("click", Message.MoreEntities())
                    .children(
                      m.entitiesLoading
                        ? "Loading…"
                        : `Show more (${number(items.total - items.items.length)} remaining)`,
                    )
                : null,
            )
        : null,
    );
});
