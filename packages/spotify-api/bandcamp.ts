import { Schema } from "effect";

export const bandcampResource = "https://music.guidefari.com/api/bandcamp";
export const bandcampExtensionCallback =
  "https://abdnacajfgondoncogcfooloenikfefa.chromiumapp.org/";

const Text = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(500));
const Milliseconds = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 86_400_000 }));
const Id = Schema.String.check(Schema.isPattern(/^[1-9][0-9]{0,15}$/));

export const BandcampTrackId = Id.pipe(Schema.brand("BandcampTrackId"));
export type BandcampTrackId = typeof BandcampTrackId.Type;

const isReleaseLink = (value: string) => {
  const url = URL.parse(value);
  return (
    url?.protocol === "https:" &&
    url.href === value &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash &&
    /^\/(?:album|track)\/[^/]+$/.test(url.pathname)
  );
};

export const BandcampTrack = Schema.Struct({
  trackId: BandcampTrackId,
  title: Text,
  artist: Text,
  album: Schema.String.check(Schema.isMaxLength(500)),
  url: Schema.String.check(Schema.isMaxLength(1000), Schema.makeFilter(isReleaseLink)),
  artId: Schema.NullOr(Id),
  durationMs: Milliseconds,
});
export type BandcampTrack = typeof BandcampTrack.Type;

export const BandcampPlay = Schema.Struct({
  ...BandcampTrack.fields,
  startedAt: Schema.Int.check(Schema.isGreaterThanOrEqualTo(Date.UTC(2026, 11, 1))),
  listenedMs: Milliseconds,
});
export type BandcampPlay = typeof BandcampPlay.Type;

export const bandcampUri = (trackId: string) => `bandcamp:track:${trackId}`;
export const bandcampArtwork = (artId: string) => `https://f4.bcbits.com/img/a${artId}_2.jpg`;
