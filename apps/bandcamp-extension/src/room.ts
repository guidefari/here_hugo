import { Context, Effect, Layer, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import { BandcampAlbumLink, BandcampTrack } from "../../../packages/spotify-api/bandcamp";
import type { BandcampNowPlaying, BandcampPlay } from "../../../packages/spotify-api/bandcamp";
import { Access, AccessOffline, SignInNeeded } from "./access";
import { bandcampApi, resource } from "./settings";

export class PlayRefused extends Schema.TaggedError<PlayRefused>()("PlayRefused", {}) {}
export class TrackUnknown extends Schema.TaggedError<TrackUnknown>()("TrackUnknown", {}) {}

const Details = Schema.Struct({
  title: Schema.String,
  tralbum_artist: Schema.String,
  album_title: Schema.NullOr(Schema.String),
  album_id: Schema.optionalKey(Schema.NullOr(Schema.Int)),
  bandcamp_url: Schema.String,
  art_id: Schema.NullOr(Schema.Int),
  label: Schema.optionalKey(Schema.NullOr(Schema.String)),
  label_id: Schema.optionalKey(Schema.NullOr(Schema.Int)),
  tracks: Schema.optionalKey(
    Schema.Array(Schema.Struct({ duration: Schema.optionalKey(Schema.NullOr(Schema.Finite)) })),
  ),
});

const AlbumDetails = Schema.Struct({
  bandcamp_url: Schema.String,
  tracks: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        track_id: Schema.Int,
        duration: Schema.optionalKey(Schema.NullOr(Schema.Finite)),
      }),
    ),
  ),
});

const milliseconds = (seconds: number | null | undefined) =>
  seconds !== null && seconds !== undefined && seconds > 0 ? Math.round(seconds * 1000) : null;

// Bandcamp sets the ID only when the artist's page is linked to that label's own account.
const labelOf = ({ label, label_id: id }: typeof Details.Type) =>
  id && label?.trim() ? { id: String(id), name: label.trim().slice(0, 500) } : null;

function releaseLink(raw: string) {
  const url = URL.parse(raw);
  return url ? `https://${url.host}${url.pathname}` : raw;
}

const make = Effect.gen(function* () {
  const http = yield* HttpClient.HttpClient;
  const access = yield* Access;

  const details = (type: "a" | "t", id: string) =>
    http
      .get(`${bandcampApi}/tralbum_details`, {
        urlParams: { band_id: "1", tralbum_type: type, tralbum_id: id },
      })
      .pipe(Effect.flatMap(HttpClientResponse.filterStatusOk));

  const albumInfo = Effect.fn("Room.albumInfo")((id: number) =>
    details("a", String(id)).pipe(
      Effect.flatMap(HttpClientResponse.schemaBodyJson(AlbumDetails)),
      Effect.flatMap((album) =>
        Schema.decodeUnknownEffect(BandcampAlbumLink)(releaseLink(album.bandcamp_url)).pipe(
          Effect.orElseSucceed(() => null),
          Effect.map((url) => ({ url, tracks: album.tracks ?? [] })),
        ),
      ),
      Effect.timeout("5 seconds"),
      Effect.orElseSucceed(() => null),
    ),
  );

  const lookup = Effect.fn("Room.lookupTrack")(
    function* (trackId: string, fallbackDurationMs?: number) {
      const track = yield* details("t", trackId).pipe(
        Effect.flatMap(HttpClientResponse.schemaBodyJson(Details)),
      );
      const album = track.album_id ? yield* albumInfo(track.album_id) : null;
      const durationMs =
        milliseconds(track.tracks?.[0]?.duration) ??
        milliseconds(album?.tracks.find((entry) => String(entry.track_id) === trackId)?.duration) ??
        fallbackDurationMs;
      const known = {
        trackId,
        title: track.title.trim(),
        artist: track.tralbum_artist.trim(),
        album: track.album_title?.trim() ?? "",
        url: releaseLink(track.bandcamp_url),
        artId: track.art_id === null ? null : String(track.art_id),
        label: labelOf(track),
        durationMs,
      };
      const albumUrl = album?.url ?? null;
      return yield* Schema.decodeUnknownEffect(BandcampTrack)(
        albumUrl === null ? known : { ...known, albumUrl },
      );
    },
    Effect.mapError(() => new TrackUnknown()),
  );

  const send = Effect.fn("Room.send")(function* (request: HttpClientRequest.HttpClientRequest) {
    const token = yield* access.token();
    const response = yield* http
      .execute(HttpClientRequest.bearerToken(request, token))
      .pipe(Effect.mapError(() => new AccessOffline()));
    yield* HttpClientResponse.matchStatus(response, {
      "2xx": () => Effect.void,
      401: () => access.forgetToken.pipe(Effect.andThen(Effect.fail(new AccessOffline()))),
      403: () => Effect.fail(new SignInNeeded()),
      422: () => Effect.fail(new PlayRefused()),
      orElse: () => Effect.fail(new AccessOffline()),
    });
  });

  return {
    lookup,
    check: () => send(HttpClientRequest.post(resource)),
    announce: (playing: BandcampNowPlaying) =>
      send(
        HttpClientRequest.post(`${resource}/now-playing`).pipe(
          HttpClientRequest.bodyJsonUnsafe(playing),
        ),
      ),
    submit: (play: BandcampPlay) =>
      send(
        HttpClientRequest.post(`${resource}/plays`).pipe(HttpClientRequest.bodyJsonUnsafe(play)),
      ),
  };
});

export class Room extends Context.Service<Room, Effect.Success<typeof make>>()("bandcamp/Room") {
  static readonly layer = Layer.effect(Room, make);
}
