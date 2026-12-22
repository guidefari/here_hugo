import { Context, Effect, Layer, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import { BandcampTrack } from "../../../packages/spotify-api/bandcamp";
import type { BandcampNowPlaying, BandcampPlay } from "../../../packages/spotify-api/bandcamp";
import { Access, AccessOffline, SignInNeeded } from "./access";
import { bandcampApi, resource } from "./settings";

export class PlayRefused extends Schema.TaggedError<PlayRefused>()("PlayRefused", {}) {}
export class TrackUnknown extends Schema.TaggedError<TrackUnknown>()("TrackUnknown", {}) {}

const Details = Schema.Struct({
  title: Schema.String,
  tralbum_artist: Schema.String,
  album_title: Schema.NullOr(Schema.String),
  bandcamp_url: Schema.String,
  art_id: Schema.NullOr(Schema.Int),
  label: Schema.optionalKey(Schema.NullOr(Schema.String)),
  label_id: Schema.optionalKey(Schema.NullOr(Schema.Int)),
  tracks: Schema.NonEmptyArray(Schema.Struct({ duration: Schema.Finite })),
});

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

  const lookup = Effect.fn("Room.lookupTrack")((trackId: string) =>
    http
      .get(`${bandcampApi}/tralbum_details`, {
        urlParams: { band_id: "1", tralbum_type: "t", tralbum_id: trackId },
      })
      .pipe(
        Effect.flatMap(HttpClientResponse.filterStatusOk),
        Effect.flatMap(HttpClientResponse.schemaBodyJson(Details)),
        Effect.flatMap((details) =>
          Schema.decodeUnknownEffect(BandcampTrack)({
            trackId,
            title: details.title.trim(),
            artist: details.tralbum_artist.trim(),
            album: details.album_title?.trim() ?? "",
            url: releaseLink(details.bandcamp_url),
            artId: details.art_id === null ? null : String(details.art_id),
            label: labelOf(details),
            durationMs: Math.round(details.tracks[0].duration * 1000),
          }),
        ),
        Effect.mapError(() => new TrackUnknown()),
      ),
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
