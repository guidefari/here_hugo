import type { ForgottenAlbum } from "../../../packages/spotify-api/listening";
import { ArtistCredit } from "./ArtistCredit";
import { CoverTile } from "./CoverTile";
import type { TileInput } from "./CoverTile";
import type { Slot } from "./slot";
import type { CoverSlot } from "./room";
import type { CommaNames } from "./credit-links";
import { meta } from "./counts";
import { albumHeard } from "./ListeningParts";
import { pickArt } from "./cover-url";
import { albumCreditHref, isSpotifySample, namesFor } from "./credit-links";
import { albumHref } from "./route";
import type { OwnerPlayback } from "./OwnerPlayerControls";
import { Room } from "./room";

const month = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" });

type Input = {
  readonly album: typeof ForgottenAlbum.Type;
  readonly commaNames: ReadonlyArray<string>;
  readonly playback: OwnerPlayback;
};

export const forgottenTile = (
  { album, commaNames, playback }: Input,
  credit: (names: CommaNames) => Slot,
): TileInput => ({
  key: `${album.sample}:${album.title}`,
  title: album.title,
  href: albumHref(album.albumRef) ?? albumCreditHref(album.detail, album.title),
  art: pickArt(null, album.albumRef, album.sample),
  credit: credit(namesFor(isSpotifySample(album.sample), commaNames)),
  meta: meta(albumHeard(album), month.format(album.last)),
  playback,
});

export const ForgottenTile = Room.fragment((h, input: Input & { readonly slot?: CoverSlot }) =>
  CoverTile(h, {
    ...forgottenTile(input, (names) => ArtistCredit(h, input.album.detail, undefined, names)),
    slot: input.slot,
  }),
);
