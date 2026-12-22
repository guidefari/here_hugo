import type { LibraryArtistPage } from "../shared/library-artist";
import { libraryAlbumArtwork } from "./library-artwork";
import { albumHref, artistHref } from "./route";
import { Cover, Room, number } from "./room";
import type { Model } from "./room";

type Page = typeof LibraryArtistPage.Type;

const Albums = Room.fragment((h, albums: Page["albums"], m: typeof Model.Type) =>
  h.ol.class("album-grid artist-albums").children(
    ...albums.map((album) =>
      h.li
        .key(album.ref.id)
        .class("album-tile")
        .children(
          h.a
            .attr("href", albumHref(album.ref) ?? "")
            .children(
              Cover(h, libraryAlbumArtwork(album.ref, m.saved, m.album), album.title),
              h.span
                .class("album-caption")
                .children(
                  h.strong.children(album.title),
                  h.span.children(
                    `${number(album.savedSongs)} matching saved ${album.savedSongs === 1 ? "song" : "songs"}`,
                  ),
                ),
            ),
        ),
    ),
  ),
);

export const ArtistAlbums = Room.fragment((h, page: Page, m: typeof Model.Type) =>
  h.section
    .class("artist-collection")
    .children(
      h.div.class("divider").attr("data-tone", "2").children(h.h2.children("Saved album editions")),
      h.p
        .class("view-note")
        .children(
          "Counts include your saved songs credited to this artist, not full album tracklists.",
        ),
      page.albums.length
        ? Albums(h, page.albums.slice(0, 6), m)
        : h.p.children("No album edition references are available for these saved songs."),
      page.albums.length > 6
        ? h.details
            .class("artist-more")
            .children(
              h.summary.children(`Show ${number(page.albums.length - 6)} more saved editions`),
              Albums(h, page.albums.slice(6), m),
            )
        : null,
    ),
);

const Collaborators = Room.fragment((h, collaborators: Page["collaborators"]) =>
  h.ul
    .class("artist-collaborators")
    .children(
      ...collaborators.map(({ ref, savedSongs }) =>
        h.li
          .key(ref.id)
          .children(
            h.a.attr("href", artistHref(ref) ?? "").children(ref.name),
            h.span.children(
              `${number(savedSongs)} shared saved ${savedSongs === 1 ? "song" : "songs"}`,
            ),
          ),
      ),
    ),
);

export const ArtistCollaborators = Room.fragment((h, page: Page) =>
  h.section
    .class("artist-collection")
    .children(
      h.div
        .class("divider")
        .attr("data-tone", "3")
        .children(h.h2.children("Also credited with in your saved songs")),
      page.collaborators.length
        ? Collaborators(h, page.collaborators.slice(0, 8))
        : h.p.children("No shared credits among these confirmed saved songs."),
      page.collaborators.length > 8
        ? h.details
            .class("artist-more")
            .children(
              h.summary.children(
                `Show ${number(page.collaborators.length - 8)} more shared credits`,
              ),
              Collaborators(h, page.collaborators.slice(8)),
            )
        : null,
    ),
);
