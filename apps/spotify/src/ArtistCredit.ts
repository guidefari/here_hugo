import type { LibraryArtistRef } from "../../../packages/spotify-api/saved-library";
import { Room } from "./room";
import { artistHref } from "./route";

export const ArtistCredit = Room.fragment(
  (h, credit: string, refs: ReadonlyArray<typeof LibraryArtistRef.Type> | undefined) => {
    if (
      !refs?.length ||
      refs.map((ref) => ref.name).join(", ") !== credit ||
      refs.some((ref) => !artistHref(ref))
    ) {
      return credit;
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
