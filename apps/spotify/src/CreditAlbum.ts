import type { LibraryCreditPage } from "../shared/library-credit";
import { AlbumHeading } from "./AlbumHeading";
import { albumCover, pickArt } from "./cover-url";
import { isSpotifyUrl, namesFor } from "./credit-links";
import { Links, editionLinks } from "./CreditHeading";
import { albumSongs } from "./credit-songs";
import type { AlbumSong } from "./credit-songs";
import { Captions } from "./ListeningParts";
import { LogRow } from "./LogRow";
import type { RowTime } from "./LogRow";
import { Message, Room, date, number } from "./room";
import type { Model } from "./room";

type Page = typeof LibraryCreditPage.Type;

const artOf = (page: Page) =>
  [
    ...page.confirmedAlbums.map((ref) => albumCover(ref)),
    ...page.items.map((item) => pickArt(null, item.albumRef, item.url)),
    ...page.history.tracks.map((track) => pickArt(null, null, track.url)),
  ].find((art) => art !== null) ?? null;

const counted = (count: number, one: string, many: string) =>
  count > 0 ? `${number(count)} ${count === 1 ? one : many}` : "";

const summary = ({ savedTotal, history: { plays } }: Page) =>
  [counted(savedTotal, "saved song", "saved songs"), counted(plays, "play", "plays")]
    .filter(Boolean)
    .join(" · ");

type HeadingInput = {
  target: { artist: string; album: string };
  page: Page | null;
  commaNames: ReadonlyArray<string>;
};

export const CreditAlbumHeading = Room.fragment((h, { target, page, commaNames }: HeadingInput) => {
  const [only, ...others] = page?.confirmedAlbums ?? [];
  const spotify =
    page !== null &&
    (page.savedTotal > 0 || page.history.tracks.some((track) => isSpotifyUrl(track.url)));
  return h.div.children(
    AlbumHeading(h, {
      title: target.album,
      art: page ? artOf(page) : null,
      credits: {
        label: null,
        names: page?.albumCredits?.length ? page.albumCredits : [target.artist],
        refs: page?.confirmedArtists,
        commaNames: namesFor(spotify, commaNames),
      },
      summary: page ? summary(page) : null,
      note: "Songs you've saved or played from this album, not the full tracklist.",
      openUrl: only && !others.length ? `https://open.spotify.com/album/${only.id}` : null,
    }),
    page && others.length ? Links(h, editionLinks(page)) : null,
  );
});

const savedTime = (saved: AlbumSong["saved"]): RowTime => {
  if (!saved) {
    return null;
  }
  if (saved.at === null) {
    return { kind: "unknown", reason: "Save date not provided" };
  }
  const iso = new Date(saved.at).toISOString();
  return { kind: "saved", iso, text: date(iso) };
};

export const CreditAlbumSongs = Room.fragment((h, page: Page, m: typeof Model.Type) => {
  const songs = albumSongs(page.items, page.history.tracks);
  const peak = Math.max(1, ...songs.map((song) => song.plays ?? 0));
  const art = artOf(page);
  return h.section
    .class("log-block counted")
    .attr("aria-label", "Saved and played songs from this album")
    .children(
      Captions(h, ["Title and artist", "Saved", "Plays"]),
      h.ol.class("log-list").children(
        ...songs.map((song, index) =>
          LogRow(h, {
            id: `credit-album-${index}`,
            key: song.key,
            kind: "track",
            title: song.title || "Untitled",
            href: song.url,
            art,
            credit: song.artist,
            artistRefs: song.artistRefs,
            commaNames: namesFor(isSpotifyUrl(song.url), m.creditNames),
            release: "",
            source: null,
            time: savedTime(song.saved),
            lead: null,
            plays: song.plays === null ? null : { count: song.plays, share: song.plays / peak },
          }),
        ),
      ),
      page.nextOffset !== null
        ? h.button
            .class("more-listening")
            .disabled(m.creditStatus !== "ready")
            .on("click", Message.MoreCredit())
            .children(m.creditStatus === "loading" ? "Loading…" : "Load more saved songs")
        : null,
    );
});
