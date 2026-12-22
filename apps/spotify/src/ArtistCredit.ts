import type { LibraryArtistRef } from "../../../packages/spotify-api/saved-library";
import { CreditName } from "./CreditName";
import { artistCreditHref, creditParts } from "./credit-links";
import type { CommaNames } from "./credit-links";
import { Room } from "./room";
import { artistHref } from "./route";

export const ArtistCredit = Room.fragment(
  (
    h,
    credit: string,
    refs: ReadonlyArray<typeof LibraryArtistRef.Type> | undefined,
    commaNames: CommaNames,
  ) => {
    if (
      !refs?.length ||
      refs.map((ref) => ref.name).join(", ") !== credit ||
      refs.some((ref) => !artistHref(ref))
    ) {
      return creditParts(credit, commaNames).flatMap((part, index) => [
        index ? ", " : "",
        CreditName(h, part, artistCreditHref(part)),
      ]);
    }
    return refs.flatMap((ref, index) => [
      index ? ", " : "",
      h.a
        .key(`${ref.id}-${index}`)
        .attr("href", artistHref(ref) ?? "")
        .children(ref.name),
    ]);
  },
);
