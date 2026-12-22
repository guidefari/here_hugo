import type { LibraryCreditPage } from "../shared/library-credit";
import { ArtistCredit } from "./ArtistCredit";
import { albumHref, artistHref } from "./route";
import { Room } from "./room";
import type { CommaNames } from "./credit-links";

type Page = typeof LibraryCreditPage.Type;

const numbered = (label: string, index: number, total: number) =>
  total > 1 ? `${label} ${index + 1}` : label;

type Link = { readonly href: string; readonly label: string };

const Links = Room.fragment((h, links: ReadonlyArray<Link>) =>
  h.ul
    .class("credit-confirmed")
    .children(
      ...links.map((link) =>
        h.li.key(link.href).children(h.a.attr("href", link.href).children(link.label)),
      ),
    ),
);

const Confirmed = Room.fragment((h, page: Page) => {
  const { confirmedArtists, confirmedAlbums } = page;
  const artists = confirmedArtists.flatMap((ref, index) => {
    const href = artistHref(ref);
    const label = numbered("Confirmed artist", index, confirmedArtists.length);
    return href ? [{ href, label: `${label}: ${ref.name}` }] : [];
  });
  const albums = confirmedAlbums.flatMap((ref, index) => {
    const href = albumHref(ref);
    const label = numbered("Confirmed album edition", index, confirmedAlbums.length);
    return href ? [{ href, label }] : [];
  });
  const links = [...artists, ...albums];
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

type HeadingInput = {
  target: { artist: string; album: string | null };
  page: Page | null;
  commaNames: CommaNames;
};

export const CreditHeading = Room.fragment((h, { target, page, commaNames }: HeadingInput) => {
  return h.div
    .class("artist-heading")
    .children(
      h.div
        .class("view-heading")
        .children(
          h.h1.children(
            target.album === null
              ? target.artist
              : ArtistCredit(h, target.artist, undefined, commaNames),
          ),
        ),
      target.album === null ? null : h.p.class("credit-album").children(target.album),
      h.p
        .class("view-note")
        .children(
          `Name match: songs credited exactly as “${target.artist}”. Different artists can share a name.`,
        ),
      page ? Confirmed(h, page) : null,
    );
});
