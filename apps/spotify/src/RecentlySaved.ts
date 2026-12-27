import type { RecentSavedAlbum, RecentSavedArtist } from "../shared/recently-saved";
import { ArtistCredit } from "./ArtistCredit";
import { CoverTile, TileGrid } from "./CoverTile";
import { count, meta } from "./counts";
import { pickArt } from "./cover-url";
import { albumCreditHref, artistCreditHref, namesFor } from "./credit-links";
import { safeLink } from "./data";
import { ownerPlayback } from "./OwnerPlayerControls";
import type { OwnerPlayback } from "./OwnerPlayerControls";
import { Section } from "./PageSection";
import { Message, Room } from "./room";
import type { Model } from "./room";
import { albumHref, artistHref } from "./route";

const recentlySavedShown = 7;
const blank = "\u00a0";
const sixMonthsMs = 180 * 86_400_000;

const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
});

const waitingHeading = {
  title: "Recently saved",
  holds: "saved",
  note: "Last 90 days",
  class: "recently-saved",
} as const;

const serviceLabel = {
  spotify: "Spotify",
  apple_music: "Apple Music",
  bandcamp: "Bandcamp",
  tidal: "TIDAL",
} as const;

const servicesLabel = (services: ReadonlyArray<keyof typeof serviceLabel>) =>
  (services.length > 1 || services[0] !== "spotify") &&
  services.map((service) => serviceLabel[service]).join(", ");

function albumSummary(album: RecentSavedAlbum) {
  const songs =
    album.recentSongs === 0
      ? "Album"
      : !album.savedAlbum && !album.isNew && album.totalSongs > album.recentSongs
        ? `+${count(album.recentSongs, "song")}`
        : count(album.recentSongs, "song");
  const day = shortDate.format(album.latestAt);
  return meta(songs, album.dateKind === "seen" ? `seen ${day}` : day);
}

function artistSummary(artist: RecentSavedArtist) {
  if (artist.firstEver) {
    const scope =
      artist.recentSongs > 0
        ? count(artist.recentSongs, "song")
        : artist.recentAlbums > 0
          ? count(artist.recentAlbums, "album")
          : null;
    return meta("First saved", scope);
  }
  if (artist.previousSaveAt !== null && artist.latestAt - artist.previousSaveAt >= sixMonthsMs) {
    const added =
      artist.recentSongs > 0
        ? `+${count(artist.recentSongs, "song")}`
        : artist.recentAlbums > 0
          ? count(artist.recentAlbums, "album")
          : null;
    return meta(added, `last in ${new Date(artist.previousSaveAt).getFullYear()}`);
  }
  if (artist.recentAlbums >= 2) {
    return meta(
      count(artist.recentAlbums, "album"),
      artist.recentSongs > 0 && count(artist.recentSongs, "song"),
    );
  }
  return meta(
    artist.recentSongs > 0
      ? count(artist.recentSongs, "song")
      : artist.recentAlbums > 0
        ? count(artist.recentAlbums, "album")
        : "Saved",
    artist.playsSince !== null && count(artist.playsSince, "play"),
  );
}

const Waiting = Room.fragment((h) =>
  TileGrid(
    h,
    Array.from({ length: recentlySavedShown }, (_, index) =>
      CoverTile(h, {
        key: `recent-saved-waiting-${index}`,
        title: blank,
        href: null,
        art: null,
        slot: "tile",
        credit: blank,
        meta: blank,
      }),
    ),
    "feature",
  ),
);

const AlbumTile = Room.fragment(
  (
    h,
    input: {
      album: RecentSavedAlbum;
      commaNames: ReadonlyArray<string>;
      playback: OwnerPlayback;
    },
  ) => {
    const { album, commaNames, playback } = input;
    const internal = albumHref(album.albumRef) ?? albumCreditHref(album.artist, album.title);
    const href = internal ?? safeLink(album.url);
    return CoverTile(h, {
      key: `rs-album:${album.key}`,
      title: album.title,
      href,
      external: !internal && href !== null,
      art: pickArt(album.image, album.albumRef, album.sample),
      slot: "tile",
      credit: ArtistCredit(
        h,
        album.artist,
        album.artistRefs,
        namesFor(album.services.includes("spotify"), commaNames),
      ),
      meta: albumSummary(album),
      playback,
    });
  },
);

const ArtistTile = Room.fragment((h, artist: RecentSavedArtist) => {
  const internal = artistHref(artist.artistRef) ?? artistCreditHref(artist.name);
  const href = internal ?? safeLink(artist.url);
  return CoverTile(h, {
    key: `rs-artist:${artist.key}`,
    title: artist.name,
    href,
    external: !internal && href !== null,
    art: pickArt(artist.image, artist.albumRef, artist.sample),
    slot: "tile",
    meta: meta(artistSummary(artist), servicesLabel(artist.services)),
  });
});

export const RecentlySaved = Room.fragment((h, m: typeof Model.Type) => {
  const page = m.recentlySaved;
  if (!page) {
    return h.div.attr("aria-hidden", "true").children(Section(h, waitingHeading, [Waiting(h)]));
  }
  const hasAlbums = page.albums.length > 0;
  const hasArtists = page.artists.length > 0;
  if (!hasAlbums && !hasArtists) {
    return null;
  }
  const kind =
    m.recentlySavedKind === "artists" && hasArtists ? "artists" : hasAlbums ? "albums" : "artists";
  const total = kind === "albums" ? page.albums.length : page.artists.length;
  const turns = Math.ceil(total / recentlySavedShown);
  const start = (m.recentlySavedTurn % turns) * recentlySavedShown;
  const tiles =
    kind === "albums"
      ? page.albums
          .slice(start, start + recentlySavedShown)
          .map((album) =>
            AlbumTile(h, { album, commaNames: m.creditNames, playback: ownerPlayback(m) }),
          )
      : page.artists
          .slice(start, start + recentlySavedShown)
          .map((artist) => ArtistTile(h, artist));
  const note = page.windowDays <= 90 ? `Last ${page.windowDays} days` : "Most recent";

  return Section(
    h,
    {
      title: "Recently saved",
      holds: "saved",
      note,
      class: "recently-saved",
      action: h.div.class("divider-actions").children(
        hasAlbums && hasArtists
          ? h.button
              .class("divider-action")
              .attr("type", "button")
              .attr("aria-pressed", kind === "albums" ? "true" : "false")
              .on("click", Message.SwitchedRecentlySavedKind({ kind: "albums" }))
              .children("Albums")
          : null,
        hasAlbums && hasArtists
          ? h.button
              .class("divider-action")
              .attr("type", "button")
              .attr("aria-pressed", kind === "artists" ? "true" : "false")
              .on("click", Message.SwitchedRecentlySavedKind({ kind: "artists" }))
              .children("Artists")
          : null,
        turns > 1
          ? h.button
              .class("divider-action")
              .attr("type", "button")
              .on("click", Message.TurnedRecentlySaved())
              .children("Show others")
          : null,
        h.a.class("divider-action").attr("href", "#/saved").children("See all"),
      ),
    },
    [TileGrid(h, tiles, "feature")],
  );
});
