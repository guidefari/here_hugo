import type { LibraryCreditPage } from "../shared/library-credit";
import { AlbumCredits } from "./AlbumCredits";
import { count, meta } from "./counts";
import { albumCover, pickArt } from "./cover-url";
import { isSpotifyUrl, namesFor } from "./credit-links";
import { albumSongs } from "./credit-songs";
import { Captions } from "./ListeningParts";
import { LogRow } from "./LogRow";
import { ShowMore } from "./Notice";
import { ownerPlayback } from "./OwnerPlayerControls";
import { OpenIn, PageHeader } from "./PageHeader";
import { albumHref } from "./route";
import { Message, Room } from "./room";
import type { Model } from "./room";
import { savedTime } from "./saved-row";

type Page = typeof LibraryCreditPage.Type;

const artOf = (page: Page) =>
  [
    ...page.confirmedAlbums.map((ref) => albumCover(ref)),
    ...page.items.map((item) => pickArt(null, item.albumRef, item.url)),
    ...page.history.tracks.map((track) => pickArt(track.artwork, null, track.url)),
  ].find((art) => art !== null) ?? null;

type HeadingInput = {
  target: { artist: string; album: string };
  page: Page | null;
  commaNames: ReadonlyArray<string>;
};

const creditsOf = (page: Page | null, artist: string) =>
  page?.albumCredits?.length ? page.albumCredits : [artist];

const Editions = Room.fragment((h, { confirmedAlbums }: Page) =>
  confirmedAlbums.map((ref, index) =>
    h.a
      .key(ref.id)
      .class("button")
      .attr("href", albumHref(ref) ?? "")
      .children(`Saved edition ${index + 1}`),
  ),
);

export const CreditAlbumHeader = Room.fragment((h, { target, page, commaNames }: HeadingInput) => {
  const [only, ...others] = page?.confirmedAlbums ?? [];
  const spotify =
    page !== null &&
    (page.savedTotal > 0 || page.history.tracks.some((track) => isSpotifyUrl(track.url)));
  return PageHeader(h, {
    title: target.album,
    art: { front: page ? artOf(page) : null },
    credit: AlbumCredits(h, {
      names: creditsOf(page, target.artist),
      refs: page?.confirmedArtists,
      commaNames: namesFor(spotify, commaNames),
    }),
    meta: page
      ? meta(
          page.savedTotal > 0 && count(page.savedTotal, "saved song"),
          page.history.plays > 0 && count(page.history.plays, "play"),
        )
      : null,
    note: "Songs you’ve saved or played, not the full tracklist.",
    actions: [
      ...(page && others.length ? Editions(h, page) : []),
      others.length ? null : OpenIn(h, only ? `https://open.spotify.com/album/${only.id}` : null),
      OpenIn(h, page?.bandcampUrl ?? null, "Bandcamp"),
    ],
  });
});

export const CreditAlbumSongs = Room.fragment((h, page: Page, m: typeof Model.Type) => {
  const songs = albumSongs(page.items, page.history.tracks);
  const albumCredit = creditsOf(page, page.artist).join(", ");
  return h.section
    .class("log-block counted bare")
    .attr("aria-label", "Saved and played songs from this album")
    .children(
      songs.some((song) => song.saved) ? Captions(h, ["Title", "Saved"]) : null,
      h.ol.class("log-list").children(
        ...songs.map((song, index) =>
          LogRow(
            h,
            {
              id: `credit-album-${index}`,
              key: song.key,
              kind: "track",
              title: song.title || "Untitled",
              href: song.url,
              art: null,
              bare: true,
              credit: song.artist === albumCredit ? "" : song.artist,
              artistRefs: song.artistRefs,
              commaNames: namesFor(isSpotifyUrl(song.url), m.creditNames),
              release: "",
              source: null,
              time: song.saved ? savedTime(song.saved.at) : null,
              lead: null,
              plays: song.plays === null ? null : { count: song.plays, share: null },
            },
            ownerPlayback(m),
          ),
        ),
      ),
      page.nextOffset !== null
        ? ShowMore(h, {
            label: "Load more saved songs",
            loading: m.creditStatus !== "ready",
            send: Message.MoreCredit(),
          })
        : null,
    );
});
