import type { LibraryArtistRef } from "../../../packages/spotify-api/saved-library";
import { ArtistCredit } from "./ArtistCredit";
import type { CommaNames } from "./credit-links";
import { safeLink } from "./data";
import { Cover, Room } from "./room";
import "./recording.css";
import "./album.css";

type Credits = {
  readonly label: string | null;
  readonly names: ReadonlyArray<string>;
  readonly refs: ReadonlyArray<typeof LibraryArtistRef.Type> | undefined;
  readonly commaNames: CommaNames;
};

const CreditList = Room.fragment((h, { label, names, refs, commaNames }: Credits) =>
  h.div.class("album-credits").children(
    label ? h.p.children(label) : null,
    h.ul.children(
      ...names.map((name) => {
        const matches = refs?.filter((ref) => ref.name === name);
        return h.li
          .key(name)
          .children(ArtistCredit(h, name, matches?.length === 1 ? matches : undefined, commaNames));
      }),
    ),
  ),
);

type Input = {
  readonly title: string;
  readonly art: string | null;
  readonly credits: Credits;
  readonly summary: string | null;
  readonly note: string;
  readonly openUrl: string | null;
};

export const AlbumHeading = Room.fragment(
  (h, { title, art, credits, summary, note, openUrl }: Input) =>
    h.div.class("recording-heading").children(
      h.div
        .class("deck")
        .children(h.div.class("disc").attr("aria-hidden", "true"), Cover(h, art, title, true)),
      h.div.class("view-heading").children(
        h.h1.children(title),
        credits.names.length ? CreditList(h, credits) : null,
        summary ? h.p.children(summary) : null,
        h.p.children(note),
        safeLink(openUrl)
          ? h.a
              .class("button")
              .attr("href", openUrl ?? "")
              .attr("target", "_blank")
              .attr("rel", "noreferrer")
              .children("Open in Spotify")
          : null,
      ),
    ),
);
