import type { LibraryCreditPage } from "../shared/library-credit";
import { AlbumWall, MostPlayed } from "./ArtistParts";
import { BackLink } from "./BackLink";
import { count, meta } from "./counts";
import { CreditAlbumHeader, CreditAlbumSongs } from "./CreditAlbum";
import { creditedAlbums } from "./credit-albums";
import { Notice, StatusNotice } from "./Notice";
import { ownerPlayback } from "./OwnerPlayerControls";
import { PageHeader, binOf } from "./PageHeader";
import { artistHref } from "./route";
import { Message, Room } from "./room";
import type { Model } from "./room";
import { SavedSongs } from "./SavedSongs";

type Page = typeof LibraryCreditPage.Type;

const texts = {
  loading: "Loading this credit…",
  unavailable: "This credit isn’t available.",
  syncing: "Listening history or the saved library isn’t ready. Try again shortly.",
  failed: "Couldn’t load this credit.",
};

const Confirmed = Room.fragment((h, { confirmedArtists }: Page) =>
  confirmedArtists.map((ref, index) =>
    h.a
      .key(ref.id)
      .class("button")
      .attr("href", artistHref(ref) ?? "")
      .children(
        confirmedArtists.length === 1 ? "Open artist page" : `${ref.name}, artist ${index + 1}`,
      ),
  ),
);

type HeaderInput = { readonly artist: string; readonly page: Page | null };

const Header = Room.fragment((h, { artist, page }: HeaderInput) => {
  const homonyms = page?.confirmedArtists.length ?? 0;
  return PageHeader(h, {
    title: artist,
    art: page ? binOf(creditedAlbums(page).map((album) => album.art)) : null,
    meta: page
      ? meta(
          page.savedTotal > 0 && count(page.savedTotal, "saved song"),
          page.history.plays > 0 && count(page.history.plays, "play"),
        )
      : null,
    note:
      homonyms > 1
        ? `Matched by name. ${homonyms} different Spotify artists use it, so check each one.`
        : `Matched by name: everything credited as “${artist}”.`,
    actions: homonyms > 0 && page ? Confirmed(h, page) : null,
  });
});

const Heading = Room.fragment((h, m: typeof Model.Type) => {
  const target = m.creditTarget;
  if (!target) {
    return PageHeader(h, { title: "Credit" });
  }
  return target.album === null
    ? Header(h, { artist: target.artist, page: m.credit })
    : CreditAlbumHeader(h, {
        target: { artist: target.artist, album: target.album },
        page: m.credit,
        commaNames: m.creditNames,
      });
});

const Results = Room.fragment((h, page: Page, m: typeof Model.Type) => {
  if (!page.savedTotal && !page.history.plays) {
    return Notice(h, {
      state: "empty",
      text: "No saved songs or timed plays are credited exactly this way.",
    });
  }
  return page.album === null
    ? h.div.children(
        AlbumWall(h, {
          albums: creditedAlbums(page),
          playback: ownerPlayback(m),
          note: "From songs you’ve saved or played, not full albums",
        }),
        MostPlayed(h, {
          history: page.history,
          commaNames: m.creditNames,
          shared: page.confirmedArtists.length > 1,
          playback: ownerPlayback(m),
        }),
        SavedSongs(h, {
          items: page.items,
          note: count(page.savedTotal, "song"),
          scope: "credit-song",
          commaNames: m.creditNames,
          more: page.nextOffset === null ? null : Message.MoreCredit(),
          loading: m.creditStatus !== "ready",
          playback: ownerPlayback(m),
        }),
      )
    : CreditAlbumSongs(h, page, m);
});

export const CreditView = Room.fragment((h, m: typeof Model.Type) =>
  h.main
    .id("main")
    .attr("tabindex", "-1")
    .class(
      `listening-home library-credit ${m.creditTarget?.album ? "library-album" : "library-artist"}`,
    )
    .children(
      BackLink(h),
      Heading(h, m),
      m.credit ? Results(h, m.credit, m) : null,
      !m.creditTarget
        ? Notice(h, { state: "empty", text: "This credit link is unavailable." })
        : m.credit && m.creditStatus === "loading"
          ? null
          : StatusNotice(h, { status: m.creditStatus, texts, retry: Message.RetryCredit() }),
    ),
);
