import { Schema } from "effect";

export const bandcampResource = "https://music.guidefari.com/api/bandcamp";
export const bandcampConnectPath = "/api/connect/bandcamp";
export const bandcampExtensionOrigin = "chrome-extension://abdnacajfgondoncogcfooloenikfefa";
export const bandcampExtensionCallback =
  "https://abdnacajfgondoncogcfooloenikfefa.chromiumapp.org/";
export const bandcampAccessIssuer = "https://muddy-wind-579f.cloudflareaccess.com";
export const bandcampClientId = "0a22a933-5390-429e-898e-7b56ee163834";

const Opaque = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(8192),
  Schema.isPattern(/^[\u0021-\u007e]+$/),
);
export const BandcampGrantRequest = Schema.Union([
  Schema.Struct({
    grant: Schema.Literal("code"),
    code: Opaque,
    verifier: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{43,128}$/)),
  }),
  Schema.Struct({ grant: Schema.Literal("refresh"), refreshToken: Opaque }),
]);
export type BandcampGrantRequest = typeof BandcampGrantRequest.Type;
export const BandcampGrant = Schema.Struct({
  access_token: Opaque,
  refresh_token: Schema.optionalKey(Opaque),
  expires_in: Schema.Finite.check(Schema.isGreaterThan(0)),
});
export type BandcampGrant = typeof BandcampGrant.Type;

const Text = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(500));
const Milliseconds = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 86_400_000 }));
const Id = Schema.String.check(Schema.isPattern(/^[1-9][0-9]{0,15}$/));

export const BandcampTrackId = Id.pipe(Schema.brand("BandcampTrackId"));
export type BandcampTrackId = typeof BandcampTrackId.Type;

const isReleaseLink = (path: RegExp) => (value: string) => {
  const url = URL.parse(value);
  return (
    url?.protocol === "https:" &&
    url.href === value &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash &&
    path.test(url.pathname)
  );
};

const ReleaseLink = Schema.String.check(
  Schema.isMaxLength(1000),
  Schema.makeFilter(isReleaseLink(/^\/(?:album|track)\/[^/]+$/)),
);
export const BandcampAlbumLink = Schema.String.check(
  Schema.isMaxLength(1000),
  Schema.makeFilter(isReleaseLink(/^\/album\/[^/]+$/)),
);

export const BandcampLabel = Schema.Struct({ id: Id, name: Text });

export const BandcampTrack = Schema.Struct({
  trackId: BandcampTrackId,
  title: Text,
  artist: Text,
  album: Schema.String.check(Schema.isMaxLength(500)),
  url: ReleaseLink,
  albumUrl: Schema.optionalKey(BandcampAlbumLink),
  artId: Schema.NullOr(Id),
  label: Schema.optionalKey(Schema.NullOr(BandcampLabel)),
  durationMs: Milliseconds,
});
export type BandcampTrack = typeof BandcampTrack.Type;

export const BandcampPlay = Schema.Struct({
  ...BandcampTrack.fields,
  startedAt: Schema.Int.check(Schema.isGreaterThanOrEqualTo(Date.UTC(2026, 11, 1))),
  listenedMs: Milliseconds,
});
export type BandcampPlay = typeof BandcampPlay.Type;

export const BandcampNowPlaying = Schema.Union([
  Schema.Struct({
    state: Schema.Literal("playing"),
    since: Schema.Int.check(Schema.isGreaterThanOrEqualTo(Date.UTC(2026, 11, 1))),
    track: BandcampTrack,
  }),
  Schema.Struct({ state: Schema.Literal("stopped") }),
]);
export type BandcampNowPlaying = typeof BandcampNowPlaying.Type;

export const bandcampUri = (trackId: string) => `bandcamp:track:${trackId}`;
export const bandcampArtwork = (artId: string) => `https://f4.bcbits.com/img/a${artId}_2.jpg`;
