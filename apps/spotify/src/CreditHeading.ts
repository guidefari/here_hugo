import type { LibraryCreditPage } from "../shared/library-credit";
import { albumHref, artistHref } from "./route";
import { Room } from "./room";

type Page = typeof LibraryCreditPage.Type;

const numbered = (label: string, index: number, total: number) =>
  total > 1 ? `${label} ${index + 1}` : label;

type Link = { readonly href: string; readonly label: string };

export const Links = Room.fragment((h, links: ReadonlyArray<Link>) =>
  h.ul
    .class("credit-confirmed")
    .children(
      ...links.map((link) =>
        h.li.key(link.href).children(h.a.attr("href", link.href).children(link.label)),
      ),
    ),
);

export const editionLinks = ({ confirmedAlbums }: Page): ReadonlyArray<Link> =>
  confirmedAlbums.flatMap((ref, index) => {
    const href = albumHref(ref);
    const label = numbered("Confirmed album edition", index, confirmedAlbums.length);
    return href ? [{ href, label }] : [];
  });

const artistLinks = ({ confirmedArtists }: Page): ReadonlyArray<Link> =>
  confirmedArtists.flatMap((ref, index) => {
    const href = artistHref(ref);
    const label =
      confirmedArtists.length === 1
        ? "Open artist page"
        : `Confirmed artist ${index + 1}: ${ref.name}`;
    return href ? [{ href, label }] : [];
  });

const Confirmed = Room.fragment((h, page: Page) => {
  const artists = artistLinks(page);
  const links = [...artists, ...editionLinks(page)];
  return h.div.children(
    artists.length > 1
      ? h.p
          .class("view-note")
          .children(
            `${artists.length} different Spotify artists are confirmed under this name. Check each one.`,
          )
      : null,
    links.length ? Links(h, links) : null,
  );
});

type HeadingInput = { artist: string; page: Page | null };

export const CreditHeading = Room.fragment((h, { artist, page }: HeadingInput) =>
  h.div
    .class("artist-heading")
    .children(
      h.div.class("view-heading").children(h.h1.children(artist)),
      h.p
        .class("view-note")
        .children(
          `Name match: songs credited exactly as “${artist}”. Different artists can share a name.`,
        ),
      page ? Confirmed(h, page) : null,
    ),
);
