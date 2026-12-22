import type { LibraryArtistRef } from "../../../packages/spotify-api/saved-library";
import { ArtistCredit } from "./ArtistCredit";
import type { CommaNames } from "./credit-links";
import { Room } from "./room";

type Input = {
  readonly names: ReadonlyArray<string>;
  readonly refs: ReadonlyArray<typeof LibraryArtistRef.Type> | undefined;
  readonly commaNames: CommaNames;
};

export const AlbumCredits = Room.fragment((h, { names, refs, commaNames }: Input) =>
  names.length
    ? h.ul.children(
        ...names.map((name) => {
          const matches = refs?.filter((ref) => ref.name === name);
          return h.li
            .key(name)
            .children(
              ArtistCredit(h, name, matches?.length === 1 ? matches : undefined, commaNames),
            );
        }),
      )
    : null,
);
