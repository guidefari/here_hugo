import { Albums, makeSpotifyLayer, Player } from "@planetaryescape/opensound";
import type { SpotifyLayerOptions } from "@planetaryescape/opensound";
import { Effect, Schema } from "effect";
import type { JWTVerifyGetKey } from "jose";
import { spotifyBackgroundClient } from "../../../packages/spotify-api/background-client";
import { spotifyCooling } from "../../../packages/spotify-api/cooldown";
import { controlSession } from "../../../packages/spotify-api/token-store";
import type { Store } from "../../../packages/spotify-api/token-store";
import {
  DeviceRequestBody,
  OwnerPlayerState,
  PlayerActionResponse,
  PlayRequestBody,
  QueueRequestBody,
  TransferRequestBody,
} from "../shared/owner-player";
import type { PlayerErrorCode } from "../shared/owner-player";
import { accessKeys, BandcampAccess, requireOwner } from "./bandcamp-access";

export interface OwnerPlayerEnv {
  readonly CURRENT?: Store;
  readonly OWNER_ACCESS_ISSUER?: string;
  readonly OWNER_ACCESS_AUDIENCE?: string;
  readonly BANDCAMP_ACCESS_ISSUER?: string;
  readonly BANDCAMP_ACCESS_AUDIENCE?: string;
}

const decodeAccess = Schema.decodeUnknownEffect(BandcampAccess);
const decodePlay = Schema.decodeUnknownEffect(Schema.fromJsonString(PlayRequestBody), {
  onExcessProperty: "error",
});
const decodeQueue = Schema.decodeUnknownEffect(Schema.fromJsonString(QueueRequestBody), {
  onExcessProperty: "error",
});
const queueLimit = 50;
const decodeDevice = Schema.decodeUnknownEffect(Schema.fromJsonString(DeviceRequestBody), {
  onExcessProperty: "error",
});
const decodeTransfer = Schema.decodeUnknownEffect(Schema.fromJsonString(TransferRequestBody), {
  onExcessProperty: "error",
});

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const bodyLimit = 2048;

function replyAction(ok: boolean, status = 200, error?: PlayerErrorCode) {
  const payload = error
    ? PlayerActionResponse.make({ ok, error })
    : PlayerActionResponse.make({ ok });
  return Response.json(payload, { status, headers });
}

interface MappedError {
  readonly status: number;
  readonly error: PlayerErrorCode;
}

interface SpotifyPlayOptions {
  device_id?: string;
  context_uri?: string;
  uris?: Array<string>;
}

function classifySpotifyError(cause: unknown): MappedError {
  const status =
    typeof cause === "object" &&
    cause !== null &&
    "status" in cause &&
    typeof cause.status === "number"
      ? cause.status
      : null;
  if (status === 404) {
    return { status: 404, error: "no_active_device" };
  }
  if (status === 403) {
    return { status: 403, error: "restricted" };
  }
  if (status === 429) {
    return { status: 429, error: "cooldown" };
  }
  return { status: 503, error: "unavailable" };
}

async function readJsonBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get("Content-Length")) > bodyLimit) {
    return null;
  }
  const text = await request.text().catch(() => null);
  if (text === null || text.length > bodyLimit) {
    return null;
  }
  return text.trim() || "{}";
}

function csrfValid(request: Request, url: URL): boolean {
  return (
    request.headers.get("Origin") === url.origin && request.headers.get("X-Owner-Control") === "1"
  );
}

export async function ownerPlayer(
  request: Request,
  env: OwnerPlayerEnv,
  now: number,
  options?: {
    readonly keys?: JWTVerifyGetKey;
    readonly httpClientLayer?: SpotifyLayerOptions["httpClientLayer"];
  },
) {
  const url = new URL(request.url);
  const { pathname } = url;
  const issuer = env.OWNER_ACCESS_ISSUER || env.BANDCAMP_ACCESS_ISSUER;
  const audience = env.OWNER_ACCESS_AUDIENCE || env.BANDCAMP_ACCESS_AUDIENCE;
  const accessResult = await decodeAccess({ issuer, audience }).pipe(
    Effect.option,
    Effect.runPromise,
  );
  if (accessResult._tag === "None" || !env.CURRENT) {
    return replyAction(false, 503, "unavailable");
  }
  const access = accessResult.value;
  const authOutcome = await requireOwner(
    request,
    access,
    options?.keys ?? accessKeys(access.issuer),
  ).pipe(
    Effect.as("ok" as const),
    Effect.catchTags({
      AccessDenied: () => Effect.succeed("denied" as const),
      AccessUnavailable: () => Effect.succeed("unavailable" as const),
    }),
    Effect.runPromise,
  );
  if (authOutcome === "denied") {
    return replyAction(false, 401, "denied");
  }
  if (authOutcome === "unavailable") {
    return replyAction(false, 503, "unavailable");
  }

  const store = env.CURRENT;
  const session = await controlSession(store);

  if (pathname === "/api/owner/player") {
    if (request.method !== "GET") {
      return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
    }
    if (!session) {
      return Response.json(
        OwnerPlayerState.make({
          controlReady: false,
          isPlaying: false,
          deviceId: null,
          devices: [],
        }),
        { headers },
      );
    }
    if (await spotifyCooling(store, "playback", now)) {
      return replyAction(false, 429, "cooldown");
    }
    const layer = makeSpotifyLayer({
      ...session,
      httpClientLayer: options?.httpClientLayer ?? spotifyBackgroundClient(store),
      retry: { maxRetries: 0 },
    });
    const state = await Effect.gen(function* () {
      const player = yield* Player;
      const [info, devices] = yield* Effect.all(
        [
          player.getPlaybackInfo().pipe(Effect.option),
          player.getMyDevices().pipe(Effect.catch(() => Effect.succeed([]))),
        ],
        { concurrency: "unbounded" },
      );
      const active = info._tag === "Some" ? info.value : null;
      return OwnerPlayerState.make({
        controlReady: true,
        isPlaying: active?.is_playing === true,
        deviceId: active?.device?.id ?? devices.find((d) => d.is_active)?.id ?? null,
        devices: devices.flatMap((d) =>
          d.id
            ? [
                {
                  id: d.id,
                  name: d.name,
                  type: d.type,
                  isActive: d.is_active,
                  volumePercent: d.volume_percent ?? null,
                },
              ]
            : [],
        ),
      });
    }).pipe(
      Effect.provide(layer),
      Effect.timeout("10 seconds"),
      Effect.match({
        onSuccess: (body) => Response.json(body, { headers }),
        onFailure: (cause) => {
          const mapped = classifySpotifyError(cause);
          return replyAction(false, mapped.status, mapped.error);
        },
      }),
      Effect.runPromise,
    );
    return state;
  }

  const actions = new Set([
    "/api/owner/player/play",
    "/api/owner/player/pause",
    "/api/owner/player/next",
    "/api/owner/player/previous",
    "/api/owner/player/transfer",
    "/api/owner/player/queue",
  ]);
  if (!actions.has(pathname)) {
    return replyAction(false, 404, "invalid");
  }
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "POST" } });
  }
  if (!csrfValid(request, url)) {
    return replyAction(false, 403, "denied");
  }
  if (!session) {
    return replyAction(false, 409, "reconsent_required");
  }
  if (await spotifyCooling(store, "playback", now)) {
    return replyAction(false, 429, "cooldown");
  }
  const raw = await readJsonBody(request);
  if (raw === null) {
    return replyAction(false, 400, "invalid");
  }

  const layer = makeSpotifyLayer({
    ...session,
    httpClientLayer: options?.httpClientLayer ?? spotifyBackgroundClient(store),
    retry: { maxRetries: 0 },
  });

  const runAction = async (
    work: (player: (typeof Player)["Service"]) => Effect.Effect<void, unknown>,
  ) =>
    Effect.gen(function* () {
      const player = yield* Player;
      yield* work(player);
    }).pipe(
      Effect.provide(layer),
      Effect.timeout("10 seconds"),
      Effect.match({
        onSuccess: () => replyAction(true, 200),
        onFailure: (cause) => {
          const mapped = classifySpotifyError(cause);
          return replyAction(false, mapped.status, mapped.error);
        },
      }),
      Effect.runPromise,
    );

  if (pathname === "/api/owner/player/play") {
    const body = await decodePlay(raw).pipe(Effect.option, Effect.runPromise);
    if (body._tag === "None" || (body.value.uri && body.value.contextUri)) {
      return replyAction(false, 400, "invalid");
    }
    const { uri, contextUri, deviceId } = body.value;
    const playOptions: SpotifyPlayOptions = {};
    if (deviceId) {
      playOptions.device_id = deviceId;
    }
    if (contextUri) {
      playOptions.context_uri = contextUri;
    }
    if (uri) {
      playOptions.uris = [uri];
    }
    return runAction((player) => player.play(playOptions));
  }

  if (pathname === "/api/owner/player/queue") {
    const body = await decodeQueue(raw).pipe(Effect.option, Effect.runPromise);
    if (body._tag === "None" || !body.value.uri === !body.value.contextUri) {
      return replyAction(false, 400, "invalid");
    }
    const { uri, contextUri, deviceId } = body.value;
    const target = deviceId ? { device_id: deviceId } : undefined;
    let queued = 0;
    return Effect.gen(function* () {
      const player = yield* Player;
      const albums = yield* Albums;
      const uris = uri
        ? [uri]
        : (yield* albums.getAlbumTracks(contextUri?.split(":")[2] ?? "", {
            limit: queueLimit,
          })).items.map((track) => track.uri);
      for (const next of uris) {
        yield* player.addToQueue(next, target);
        queued += 1;
      }
    }).pipe(
      Effect.provide(layer),
      Effect.timeout("25 seconds"),
      Effect.match({
        onSuccess: () =>
          Response.json(PlayerActionResponse.make({ ok: true, queued }), { headers }),
        onFailure: (cause) => {
          const mapped = classifySpotifyError(cause);
          return Response.json(
            PlayerActionResponse.make({ ok: false, error: mapped.error, queued }),
            { status: mapped.status, headers },
          );
        },
      }),
      Effect.runPromise,
    );
  }

  if (pathname === "/api/owner/player/transfer") {
    const body = await decodeTransfer(raw).pipe(Effect.option, Effect.runPromise);
    if (body._tag === "None") {
      return replyAction(false, 400, "invalid");
    }
    return runAction((player) =>
      player.transferPlayback(
        body.value.deviceId,
        body.value.play === undefined ? undefined : { play: body.value.play },
      ),
    );
  }

  const body = await decodeDevice(raw).pipe(Effect.option, Effect.runPromise);
  if (body._tag === "None") {
    return replyAction(false, 400, "invalid");
  }
  const deviceOptions = body.value.deviceId ? { device_id: body.value.deviceId } : undefined;
  if (pathname === "/api/owner/player/pause") {
    return runAction((player) => player.pause(deviceOptions));
  }
  if (pathname === "/api/owner/player/next") {
    return runAction((player) => player.skipToNext(deviceOptions));
  }
  return runAction((player) => player.skipToPrevious(deviceOptions));
}
