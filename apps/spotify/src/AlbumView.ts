import type { LibraryAlbumPage } from "../shared/library-album";
import { reminderArtwork } from "../shared/reminder-artwork";
import { AlbumCredits } from "./AlbumCredits";
import { BackLink } from "./BackLink";
import { count } from "./counts";
import { pickArt } from "./cover-url";
import { Captions } from "./ListeningParts";
import { LogRow } from "./LogRow";
import { Notice, ShowMore, StatusNotice } from "./Notice";
import { OwnerPlayButton, QueueButton, ownerPlayback } from "./OwnerPlayerControls";
import type { OwnerPlayback } from "./OwnerPlayerControls";
import { OpenIn, PageHeader } from "./PageHeader";
import { Message, Room } from "./room";
import type { Model } from "./room";
import { savedSongRow } from "./saved-row";

type Page = typeof LibraryAlbumPage.Type;
type Input = {
  readonly page: Page;
  readonly commaNames: ReadonlyArray<string>;
  readonly m: typeof Model.Type;
};

const texts = {
  loading: "Loading album…",
  unavailable: "This edition has no available saved songs.",
  syncing: "The saved library cache isn’t ready. Try again shortly.",
  failed: "Couldn’t load saved songs from this edition.",
};

const AlbumQueue = Room.fragment((h, page: Page, playback: OwnerPlayback) =>
  playback
    ? QueueButton(h, { url: page.url, title: page.title, playback, class: "button queue-album" })
    : null,
);

const Header = Room.fragment((h, { page, commaNames, m }: Input) =>
  PageHeader(h, {
    title: page.title,
    art: { front: pickArt(reminderArtwork(page.image), page, null) },
    credit: AlbumCredits(h, { names: page.credits, refs: page.artistRefs, commaNames }),
    meta: `${count(page.total, "saved song")} from this edition`,
    note: "Songs saved in your library, not the full album tracklist.",
    actions: [
      OwnerPlayButton(h, { url: page.url, m, label: "Play album" }),
      AlbumQueue(h, page, ownerPlayback(m)),
      OpenIn(h, page.url),
      OpenIn(h, page.bandcampUrl ?? null, "Bandcamp"),
    ],
  }),
);

const Songs = Room.fragment((h, { page, commaNames, m }: Input) => {
  const [credit, ...others] = page.credits;
  return h.section
    .class("log-block bare")
    .attr("aria-label", "Saved songs from this edition")
    .children(
      Captions(h, ["Title", "Saved"]),
      h.ol.class("log-list").children(
        ...page.items.map((item, index) =>
          LogRow(
            h,
            {
              ...savedSongRow({ item, index, scope: "album-song", commaNames }),
              bare: true,
              credit: !others.length && item.artist === credit ? "" : item.artist,
              release: "",
            },
            ownerPlayback(m),
          ),
        ),
      ),
    );
});

export const AlbumView = Room.fragment((h, m: typeof Model.Type) => {
  const input = m.album ? { page: m.album, commaNames: m.creditNames, m } : null;
  return h.main
    .id("main")
    .attr("tabindex", "-1")
    .class("listening-home library-album")
    .children(
      BackLink(h),
      input ? Header(h, input) : PageHeader(h, { title: "Album" }),
      input ? Songs(h, input) : null,
      m.album && m.album.nextOffset !== null
        ? ShowMore(h, {
            label: "Load more saved songs",
            loading: m.albumStatus !== "ready",
            send: Message.MoreAlbum(),
          })
        : null,
      !m.albumTarget
        ? Notice(h, { state: "empty", text: "This album link is unavailable." })
        : m.album && m.albumStatus === "loading"
          ? null
          : StatusNotice(h, { status: m.albumStatus, texts, retry: Message.RetryAlbum() }),
    );
});
