import { forgottenPicks } from "../../../packages/spotify-api/listening";
import type { ForgottenAlbum } from "../../../packages/spotify-api/listening";
import { TileGrid } from "./CoverTile";
import { count } from "./counts";
import { byHeard } from "./ListeningParts";
import { ForgottenTile } from "./ForgottenTile";
import { Notice } from "./Notice";
import { ownerPlayback } from "./OwnerPlayerControls";
import { OnThisDay } from "./OnThisDay";
import { PageHeader } from "./PageHeader";
import { Rediscovery } from "./Rediscovery";
import { Section } from "./PageSection";
import { forgottenHref } from "./route";
import { Message, Room } from "./room";
import type { Model } from "./room";

type Albums = ReadonlyArray<typeof ForgottenAlbum.Type>;

const yearOf = ({ last }: typeof ForgottenAlbum.Type) => String(new Date(last).getFullYear());

const YearNav = Room.fragment((h, albums: Albums, selected: string | null) => {
  const years = [...new Set(albums.map(yearOf))].sort().reverse();
  const link = (year: string | null, label: string) =>
    h.a
      .key(label)
      .attr("href", forgottenHref(year))
      .attr("aria-current", year === selected ? "page" : undefined)
      .children(label);
  return h.nav
    .class("month-nav is-years")
    .attr("aria-label", "Year last played")
    .children(link(null, "Today’s picks"), ...years.map((year) => link(year, year)));
});

const Shown = Room.fragment((h, m: typeof Model.Type, albums: Albums) => {
  const year = m.forgottenYear;
  const shown = year
    ? albums.filter((album) => yearOf(album) === year).sort(byHeard)
    : albums.slice(0, forgottenPicks);
  if (!shown.length) {
    return Notice(h, {
      state: "empty",
      text: year ? `Nothing you left behind in ${year}.` : "Nothing forgotten yet.",
    });
  }
  return Section(
    h,
    {
      title: year ? `Last played in ${year}` : "Today’s picks",
      holds: "albums",
      note: year ? `${count(shown.length, "album")}, most played first` : "A new set every day",
    },
    [
      TileGrid(
        h,
        shown.map((album) =>
          ForgottenTile(h, { album, commaNames: m.creditNames, playback: ownerPlayback(m) }),
        ),
      ),
    ],
  );
});

export const ForgottenView = Room.fragment((h, m: typeof Model.Type) => {
  const picks = m.forgottenYear ? null : m.forgotten?.albums;
  const albums = m.everyForgotten?.albums ?? (picks?.length ? picks : null);
  const shelves = m.forgottenYear === null && (albums !== null || m.everyForgottenFailed);
  return h.main
    .id("main")
    .attr("tabindex", "-1")
    .class("listening-home entity-view")
    .children(
      PageHeader(h, {
        title: "Remember these?",
        meta: "Albums you played 30 times or more, then left for six months",
      }),
      YearNav(h, m.everyForgotten?.albums ?? [], m.forgottenYear),
      albums
        ? Shown(h, m, albums)
        : m.everyForgottenFailed
          ? Notice(h, {
              state: "failed",
              text: "Couldn’t load these albums.",
              retry: Message.RetryEveryForgotten(),
            })
          : Notice(h, { state: "loading", text: "Loading…" }),
      shelves ? OnThisDay(h, m) : null,
      shelves ? Rediscovery(h, m) : null,
    );
});
