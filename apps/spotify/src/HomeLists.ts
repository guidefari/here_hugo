import { ArtistCredit } from "./ArtistCredit";
import { BackLink } from "./BackLink";
import { VirtualTiles } from "./CoverTile";
import { count } from "./counts";
import { forgottenTile } from "./ForgottenTile";
import { AlbumGrid, RecentList } from "./ListeningParts";
import { ListeningControls } from "./ListeningControls";
import { ListeningStatus } from "./ListeningStatus";
import { Notice, ShowMore } from "./Notice";
import { ownerPlayback } from "./OwnerPlayerControls";
import { PageHeader } from "./PageHeader";
import type { RecentRow } from "./recent-feed";
import { Message, Room } from "./room";
import type { Model } from "./room";

const Forgotten = Room.fragment((h, m: typeof Model.Type) => {
  const albums = m.everyForgotten?.albums;
  if (!albums) {
    return m.everyForgottenFailed
      ? Notice(h, {
          state: "failed",
          text: "Couldn’t load these albums.",
          retry: Message.RetryEveryForgotten(),
        })
      : Notice(h, { state: "loading", text: "Loading…" });
  }
  const playback = ownerPlayback(m);
  return VirtualTiles(
    h,
    [...albums]
      .sort((a, b) => b.plays - a.plays)
      .map((album) =>
        forgottenTile({ album, commaNames: m.creditNames, playback }, (names) =>
          ArtistCredit(h, album.detail, undefined, names),
        ),
      ),
  );
});

const Rotation = Room.fragment((h, m: typeof Model.Type) =>
  m.rotation
    ? AlbumGrid(h, {
        items: m.rotation.albums,
        artwork: m.rotation.artwork,
        commaNames: m.creditNames,
        playback: ownerPlayback(m),
      })
    : Notice(h, { state: "loading", text: "Loading…" }),
);

export const Log = Room.fragment(
  (h, input: { m: typeof Model.Type; rows: ReadonlyArray<RecentRow> }) => {
    const { m, rows } = input;
    const page = m.listening;
    return h.div.class("log-page").children(
      ListeningControls(h, m),
      ListeningStatus(h, m),
      m.listeningLoading && !page ? Notice(h, { state: "loading", text: "Loading plays…" }) : null,
      page && !rows.length && !m.listeningLoading
        ? Notice(h, { state: "empty", text: "No plays recorded yet." })
        : null,
      page && rows.length ? RecentList(h, rows, m.creditNames, ownerPlayback(m)) : null,
      page?.nextCursor && rows.length
        ? ShowMore(h, {
            label: "Load earlier plays",
            loading: m.listeningLoading,
            disabled: m.listeningLoading || m.listeningError,
            auto: true,
            send: Message.MoreListening(),
          })
        : null,
    );
  },
);

export const HomeListView = Room.fragment(
  (h, input: { m: typeof Model.Type; rows: ReadonlyArray<RecentRow> }) => {
    const { m, rows } = input;
    const list = m.homeList ?? "played";
    const total = m.everyForgotten?.albums.length;
    const headings = {
      forgotten: {
        title: "Remember these?",
        meta: total ? `${count(total, "album")}, most played first` : null,
      },
      rotation: {
        title: "On rotation",
        meta: `Most played albums, last ${m.rotation?.days ?? "7"} days`,
      },
      played: { title: "Just played", meta: null },
    };
    return h.main
      .key(`home-${list}`)
      .id("main")
      .attr("tabindex", "-1")
      .class("listening-home entity-view")
      .children(
        BackLink(h, "#/recent"),
        PageHeader(h, headings[list]),
        list === "forgotten" ? Forgotten(h, m) : null,
        list === "rotation" ? Rotation(h, m) : null,
        list === "played" ? Log(h, { m, rows }) : null,
      );
  },
);
