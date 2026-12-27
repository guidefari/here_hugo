import type { LibraryArtistPage } from "../shared/library-artist";
import { AlbumWall, Collaborators, MostPlayed } from "./ArtistParts";
import { BackLink } from "./BackLink";
import { count, meta } from "./counts";
import { creditedAlbums, savedAlbums } from "./credit-albums";
import { Notice, StatusNotice } from "./Notice";
import { OwnerPlayButton, ownerPlayback } from "./OwnerPlayerControls";
import { OpenIn, PageHeader, binOf } from "./PageHeader";
import { Message, Room } from "./room";
import type { Model } from "./room";
import { SavedSongs } from "./SavedSongs";

const texts = {
  loading: "Loading artist…",
  unavailable: "No available saved songs with confirmed credits for this artist.",
  syncing: "The saved library or artist credit index isn’t ready. Try again shortly.",
  failed: "Couldn’t load this artist’s saved songs.",
};

const Results = Room.fragment((h, page: typeof LibraryArtistPage.Type, m: typeof Model.Type) => {
  const named = m.credit?.artist === page.name && m.credit.album === null ? m.credit : null;
  const plays = named && named.confirmedArtists.length <= 1 ? named : null;
  const saved = savedAlbums(page);
  const albums = plays ? creditedAlbums(plays, saved) : saved;
  return h.div.children(
    PageHeader(h, {
      title: page.name,
      art: binOf(albums.map((album) => album.art)),
      meta: meta(count(page.totalSongs, "saved song"), plays && count(plays.history.plays, "play")),
      actions: [
        OwnerPlayButton(h, { url: page.url, m, label: "Play artist" }),
        OpenIn(h, page.url),
      ],
    }),
    AlbumWall(h, {
      albums,
      note: "From songs you’ve saved or played, not full albums",
      playback: ownerPlayback(m),
    }),
    named
      ? MostPlayed(h, {
          history: named.history,
          commaNames: m.creditNames,
          shared: !plays,
          playback: ownerPlayback(m),
        })
      : null,
    SavedSongs(h, {
      items: page.items,
      note: `${count(page.totalSongs, "song")} with a confirmed credit`,
      scope: "artist-song",
      commaNames: m.creditNames,
      more: page.nextOffset === null ? null : Message.MoreArtist(),
      loading: m.artistStatus !== "ready",
      playback: ownerPlayback(m),
    }),
    Collaborators(h, page.collaborators),
  );
});

export const ArtistView = Room.fragment((h, m: typeof Model.Type) =>
  h.main
    .id("main")
    .attr("tabindex", "-1")
    .class("listening-home library-artist")
    .children(
      BackLink(h),
      m.artist ? Results(h, m.artist, m) : PageHeader(h, { title: "Artist" }),
      !m.artistTarget
        ? Notice(h, { state: "empty", text: "This artist link is unavailable." })
        : m.artist && m.artistStatus === "loading"
          ? null
          : StatusNotice(h, { status: m.artistStatus, texts, retry: Message.RetryArtist() }),
    ),
);
