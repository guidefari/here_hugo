import { Schema } from "effect";

export const PlayerDevice = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  type: Schema.String,
  isActive: Schema.Boolean,
  volumePercent: Schema.NullOr(Schema.Int),
});

export const OwnerPlayerState = Schema.Struct({
  controlReady: Schema.Boolean,
  isPlaying: Schema.Boolean,
  deviceId: Schema.NullOr(Schema.String),
  devices: Schema.Array(PlayerDevice),
});

export const PlayerErrorCode = Schema.Literals([
  "no_active_device",
  "restricted",
  "cooldown",
  "reconsent_required",
  "unavailable",
  "invalid",
  "denied",
]);

export const PlayerActionResponse = Schema.Struct({
  ok: Schema.Boolean,
  error: Schema.optionalKey(PlayerErrorCode),
  queued: Schema.optionalKey(Schema.Int),
});

export const SpotifyTrackUri = Schema.String.check(
  Schema.isPattern(/^spotify:track:[a-zA-Z0-9]{22}$/),
);
export const SpotifyContextUri = Schema.String.check(
  Schema.isPattern(/^spotify:(?:album|artist|playlist):[a-zA-Z0-9]{22}$/),
);

export const PlayRequestBody = Schema.Struct({
  uri: Schema.optionalKey(SpotifyTrackUri),
  contextUri: Schema.optionalKey(SpotifyContextUri),
  deviceId: Schema.optionalKey(Schema.NonEmptyString),
});

export const SpotifyAlbumUri = Schema.String.check(
  Schema.isPattern(/^spotify:album:[a-zA-Z0-9]{22}$/),
);
export const QueueRequestBody = Schema.Struct({
  uri: Schema.optionalKey(SpotifyTrackUri),
  contextUri: Schema.optionalKey(SpotifyAlbumUri),
  deviceId: Schema.optionalKey(Schema.NonEmptyString),
});

export const DeviceRequestBody = Schema.Struct({
  deviceId: Schema.optionalKey(Schema.NonEmptyString),
});

export const TransferRequestBody = Schema.Struct({
  deviceId: Schema.NonEmptyString,
  play: Schema.optionalKey(Schema.Boolean),
});

export type PlayerDevice = typeof PlayerDevice.Type;
export type OwnerPlayerState = typeof OwnerPlayerState.Type;
export type PlayerErrorCode = typeof PlayerErrorCode.Type;
export type PlayerActionResponse = typeof PlayerActionResponse.Type;

const trackUrlPattern = /^https:\/\/open\.spotify\.com\/track\/([a-zA-Z0-9]{22})(?:$|\?)/;
const contextUrlPattern =
  /^https:\/\/open\.spotify\.com\/(album|artist|playlist)\/([a-zA-Z0-9]{22})(?:$|\?)/;

export function spotifyTargetFromUrl(
  url: string | null | undefined,
): { readonly uri?: string; readonly contextUri?: string } | null {
  if (!url) {
    return null;
  }
  const track = trackUrlPattern.exec(url);
  if (track?.[1]) {
    return { uri: `spotify:track:${track[1]}` };
  }
  const context = contextUrlPattern.exec(url);
  if (context?.[1] && context[2]) {
    return { contextUri: `spotify:${context[1]}:${context[2]}` };
  }
  return null;
}
