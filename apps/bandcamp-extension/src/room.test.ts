import { Effect, Layer, Redacted } from "effect";
import { HttpClient, HttpClientResponse, UrlParams } from "effect/http";
import { expect, it } from "vitest";
import { Access } from "./access";
import { Room, TrackUnknown } from "./room";
import { freshLive } from "./state";

interface FakeTrackResponse {
  readonly title: string;
  readonly tralbum_artist: string;
  readonly album_title: string | null;
  readonly album_id: number | null;
  readonly bandcamp_url: string;
  readonly art_id: number | null;
  readonly label: string | null;
  readonly label_id: number | null;
  readonly tracks: ReadonlyArray<{ readonly duration?: number | null }>;
}

interface FakeAlbumResponse {
  readonly bandcamp_url: string;
  readonly tracks?: ReadonlyArray<{
    readonly track_id: number;
    readonly duration?: number | null;
  }>;
}

type FakeResponse = FakeTrackResponse | FakeAlbumResponse;

const fakeAccess = Layer.succeed(Access, {
  connect: () => Effect.void,
  token: () => Effect.succeed(Redacted.make("token")),
  forgetToken: Effect.succeed(freshLive),
});

const roomWith = (responses: ReadonlyMap<string, FakeResponse>) =>
  Room.layer.pipe(
    Layer.provide(fakeAccess),
    Layer.provide(
      Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.make((request) => {
          const params = new URLSearchParams(UrlParams.toString(request.urlParams));
          const key = `${params.get("tralbum_type")}:${params.get("tralbum_id")}`;
          const body = responses.get(key);
          return Effect.succeed(
            HttpClientResponse.fromWeb(
              request,
              body === undefined ? new Response(null, { status: 404 }) : Response.json(body),
            ),
          );
        }),
      ),
    ),
  );

const lookup = (
  responses: ReadonlyMap<string, FakeResponse>,
  trackId: string,
  fallbackDurationMs?: number,
) =>
  Effect.runPromise(
    Effect.gen(function* () {
      return yield* (yield* Room).lookup(trackId, fallbackDurationMs);
    }).pipe(Effect.provide(roomWith(responses))),
  );

const baseTrack: Omit<FakeTrackResponse, "tracks"> = {
  title: "judge",
  tralbum_artist: "Space Afrika",
  album_title: "hybtwibt?",
  album_id: 2_035_780_857,
  bandcamp_url: "https://space-afrika.bandcamp.com/track/judge",
  art_id: 3_822_153_582,
  label: null,
  label_id: null,
};

it("reads duration from the album when a non-previewable track has an empty tracks list", async () => {
  const track = await lookup(
    new Map<string, FakeResponse>([
      ["t:960754385", { ...baseTrack, tracks: [] }],
      [
        "a:2035780857",
        {
          bandcamp_url: "https://space-afrika.bandcamp.com/album/hybtwibt",
          tracks: [
            { track_id: 968_738_626, duration: 205.577 },
            { track_id: 960_754_385, duration: 97.8654 },
          ],
        },
      ],
    ]),
    "960754385",
  );

  expect(track).toEqual({
    trackId: "960754385",
    title: "judge",
    artist: "Space Afrika",
    album: "hybtwibt?",
    url: "https://space-afrika.bandcamp.com/track/judge",
    albumUrl: "https://space-afrika.bandcamp.com/album/hybtwibt",
    artId: "3822153582",
    label: null,
    durationMs: 97_865,
  });
});

it("falls back to the player duration when neither track nor album provides one", async () => {
  const track = await lookup(
    new Map<string, FakeResponse>([["t:960754385", { ...baseTrack, album_id: null, tracks: [] }]]),
    "960754385",
    97_865,
  );

  expect(track.durationMs).toBe(97_865);
  expect(track.albumUrl).toBeUndefined();
});

it("fails with TrackUnknown when no duration is available anywhere", async () => {
  const error = await Effect.runPromise(
    Effect.gen(function* () {
      return yield* (yield* Room).lookup("960754385");
    }).pipe(
      Effect.provide(
        roomWith(
          new Map<string, FakeResponse>([
            ["t:960754385", { ...baseTrack, album_id: null, tracks: [] }],
          ]),
        ),
      ),
      Effect.flip,
    ),
  );

  expect(error).toBeInstanceOf(TrackUnknown);
});
