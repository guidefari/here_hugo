import type { ForgottenAlbum } from "../../../packages/spotify-api/listening";
import { ArtistCredit } from "./ArtistCredit";
import { CoverTile } from "./CoverTile";
import { count, meta } from "./counts";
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

export const ForgottenTile = Room.fragment((h, { album, commaNames, playback }: Input) =>
  CoverTile(h, {
    key: `${album.sample}:${album.title}`,
    title: album.title,
    href: albumHref(album.albumRef) ?? albumCreditHref(album.detail, album.title),
    art: pickArt(null, album.albumRef, album.sample),
    credit: ArtistCredit(
      h,
      album.detail,
      undefined,
      namesFor(isSpotifySample(album.sample), commaNames),
    ),
    meta: meta(count(album.plays, "play"), month.format(album.last)),
    playback,
  }),
);
