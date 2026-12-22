import { Option, Schema } from "effect";
import type { ArtworkLookup } from "./artwork";
import { musicJob } from "@here/telemetry/music";
import { NowPlaying } from "../src/data";
import { recentAppleTrack } from "./apple";
import { scheduled } from "./scheduled";
import { atlasResponse } from "./atlas";
import { historySummary } from "./history-summary";
import { connect } from "./connect";
import type { Store } from "./poll";
import { Catalogue } from "../src/playlists";
import { cataloguePage } from "../../../packages/spotify-api/catalogue-page";
import { Enrichment } from "../../../packages/spotify-api/playlist-enrichment";
import { applyEnrichment } from "../../../packages/spotify-api/apply-enrichment";
import type { D1Database } from "@cloudflare/workers-types";
import { bandcamp } from "./bandcamp";
import type { BandcampEnv } from "./bandcamp";
import { latestPlayback } from "./bandcamp-playing";
import { bandcampConnect } from "./bandcamp-connect";
import { bandcampConnectPath } from "../../../packages/spotify-api/bandcamp";
import { artworkArchive, covers } from "./covers";
import type { CoverBucket, CoverImages } from "./covers";
import { Effect } from "effect";
import { listening } from "./listening";
import { listeningArchive } from "./listening-archive";
import { listeningTimeline } from "./listening-timeline";
import { recording } from "./recording";
import { labelLibrary } from "./record-labels";
import { savedLibrary } from "./saved-library";
import { libraryAlbum } from "./library-album";
import { libraryArtist } from "./library-artist";
import { creditNames, libraryCredit } from "./library-credit";
import { historyHealth } from "../../../packages/spotify-api/history-health";
import { forgottenAlbums } from "./forgotten";
import { listeningEntities } from "./listening-entities";
import { listeningVisibility } from "./listening-visibility";
import { loadLikeAssociations, playRefs } from "./listening-refs";
import { hiddenListeningTrack } from "../../../packages/spotify-api/listening";
import { handleListener } from "./listener";
import type { ListenerEnv } from "./listener/config";

interface Environment extends ListenerEnv, BandcampEnv {
  readonly CURRENT: Store;
  readonly MONITOR?: Pick<Store, "put">;
  readonly PUBLISH_KEY?: string;
  readonly HISTORY?: D1Database;
  readonly COVERS?: CoverBucket;
  readonly IMAGES?: CoverImages;
  readonly ASSETS: { fetch(request: Request): Promise<Response> };
}

const key = "playback";
async function observeRequest(
  operation: "listening.timeline" | "listening.recording",
  ctx: { waitUntil(task: Promise<boolean>): void } | undefined,
  run: () => Promise<Response>,
) {
  const job = musicJob(operation, "request");
  let ok = false;
  try {
    const response = await run();
    ok = response.status < 500;
    return response;
  } finally {
    ctx?.waitUntil(job.finish(ok));
  }
}
const idle = { state: "idle", track: null };
const spotifyTrackUrl = /^https:\/\/open\.spotify\.com\/track\/([a-zA-Z0-9]{22})$/;
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(NowPlaying));
const snapshot = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      ...NowPlaying.fields,
      observed: Schema.Number,
      since: Schema.optionalKey(Schema.Number),
    }),
  ),
);

async function playbackRefs<
  T extends {
    readonly service?: string | undefined;
    readonly track: (typeof NowPlaying.Type)["track"];
  },
>(state: T, current: Store, hidden: Parameters<typeof loadLikeAssociations>[1]) {
  const trackId = spotifyTrackUrl.exec(state.track?.url ?? "")?.[1];
  if (!state.track || trackId === undefined || state.service === "Apple Music") {
    return state;
  }
  const links = await Effect.runPromise(loadLikeAssociations(current, hidden));
  const { artist, album } = state.track;
  const refs = playRefs({ uri: `spotify:track:${trackId}`, artist, album }, links);
  return { ...state, track: { ...state.track, ...refs } };
}

export default {
  scheduled,
  async fetch(
    request: Request,
    env: Environment,
    ctx?: { waitUntil(task: Promise<unknown>): void },
  ) {
    const url = new URL(request.url);
    const { pathname } = url;
    const artwork: ArtworkLookup = {
      fetch: (input, init) => fetch(input, init),
      archive: artworkArchive(env.COVERS, (task) => ctx?.waitUntil(task)),
    };
    if (!pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }
    if (pathname.startsWith("/api/covers/")) {
      return covers(
        request,
        env.COVERS,
        {
          fetch: (input, init) => fetch(input, init),
          images: env.IMAGES,
          defer: ctx && ((task) => ctx.waitUntil(task)),
        },
        ctx,
      );
    }
    if (pathname === bandcampConnectPath) {
      return bandcampConnect(request, (input, init) => fetch(input, init));
    }
    if (pathname === "/api/bandcamp" || pathname.startsWith("/api/bandcamp/")) {
      return bandcamp(request, env, Date.now());
    }
    if (pathname === "/api/health") {
      return historyHealth(request, env.HISTORY, Date.now());
    }
    if (pathname === "/api/auth/spotify/callback") {
      return connect(request, env.CURRENT);
    }
    if (pathname.startsWith("/api/listener/") || pathname.startsWith("/api/auth/gbfm/")) {
      if (env.LISTENER_STATE) {
        return handleListener(request, env);
      }
      return Response.json(
        { kind: "unavailable" },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (pathname === "/api/listening/history/summary") {
      return historySummary(request, env.CURRENT);
    }
    if (pathname === "/api/listening/history") {
      return atlasResponse(request, env.CURRENT, env.HISTORY);
    }
    if (pathname === "/api/listening/labels") {
      return labelLibrary(request, env.CURRENT, env.HISTORY);
    }
    if (pathname === "/api/listening/recording") {
      return observeRequest("listening.recording", ctx, () =>
        recording(request, env.HISTORY, env.CURRENT, Date.now(), {
          fetch: (input, init) => fetch(input, init),
        }),
      );
    }
    if (pathname === "/api/listening/timeline") {
      return observeRequest("listening.timeline", ctx, () =>
        listeningTimeline(request, env.HISTORY, env.CURRENT, Date.now(), artwork),
      );
    }
    if (pathname === "/api/listening/archive") {
      return listeningArchive(request, env.HISTORY, env.CURRENT, Date.now(), artwork);
    }
    if (pathname === "/api/listening/saved") {
      return savedLibrary(request, env.HISTORY, env.CURRENT, artwork);
    }
    if (pathname === "/api/listening/library/album") {
      return libraryAlbum(request, env.CURRENT, env.HISTORY);
    }
    if (pathname === "/api/listening/library/artist") {
      return libraryArtist(request, env.CURRENT);
    }
    if (pathname === "/api/listening/library/credit") {
      return libraryCredit(request, env.HISTORY, env.CURRENT);
    }
    if (pathname === "/api/listening/credit-names") {
      return creditNames(request, env.CURRENT);
    }
    if (pathname === "/api/listening/entities") {
      return listeningEntities(request, env.HISTORY, env.CURRENT, Date.now(), artwork);
    }
    if (pathname === "/api/listening/forgotten") {
      return forgottenAlbums(request, env.CURRENT, Date.now());
    }
    if (pathname === "/api/listening") {
      return listening(request, env.HISTORY, env.CURRENT, Date.now(), artwork);
    }
    if (pathname === "/api/playlists" && request.method === "GET") {
      const headers = { "Cache-Control": "no-store" };
      const raw = await env.CURRENT.get("catalogue:public");
      const value = Schema.decodeUnknownOption(Schema.fromJsonString(Catalogue))(raw);
      if (Option.isNone(value)) {
        return new Response(null, { status: 503, headers });
      }
      const extra = await env.CURRENT.get("catalogue:enrichment").catch(() => null);
      const enrichment = extra
        ? Schema.decodeUnknownOption(Schema.fromJsonString(Enrichment))(extra)
        : Option.none();
      const catalogue = Option.isSome(enrichment)
        ? applyEnrichment(value.value, enrichment.value)
        : value.value;
      const page = cataloguePage(catalogue, url.searchParams);
      return Response.json(page.data, { status: page.status, headers });
    }
    if (pathname !== "/api/now-playing") {
      return new Response(null, { status: 403 });
    }
    if (request.method === "GET") {
      const job = musicJob("spotify.feed", "snapshot");
      const current = await env.CURRENT.get(key).catch(() => undefined);
      const saved = current ? Option.getOrUndefined(snapshot(current)) : undefined;
      const fresh = !!saved && saved.observed > Date.now() - 90_000;
      ctx?.waitUntil(job.finish(current !== undefined && (!current || !!saved)));
      if (current === undefined) {
        return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
      const spotify =
        saved?.state === "playing" && saved.track && fresh
          ? { service: saved.service, state: saved.state, track: saved.track }
          : idle;
      const state = await latestPlayback(
        env.CURRENT,
        { current: spotify, playing: spotify !== idle, since: saved?.since },
        Date.now(),
      );
      const visibility = await listeningVisibility(env.CURRENT).pipe(
        Effect.option,
        Effect.runPromise,
      );
      if (Option.isNone(visibility)) {
        return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
      if (state.track && hiddenListeningTrack(state.track, visibility.value)) {
        return Response.json(idle, { headers: { "Cache-Control": "no-store" } });
      }
      if (!state.track && url.searchParams.get("recent") === "apple") {
        const recentApple = await recentAppleTrack(env.CURRENT, visibility.value, Date.now());
        if (recentApple) {
          return Response.json(
            { ...idle, recentApple },
            { headers: { "Cache-Control": "no-store" } },
          );
        }
      }
      const body = await playbackRefs(state, env.CURRENT, visibility.value);
      return Response.json(body, { headers: { "Cache-Control": "no-store" } });
    }
    if (
      request.method !== "PUT" ||
      !env.PUBLISH_KEY ||
      request.headers.get("Authorization") !== `Bearer ${env.PUBLISH_KEY}`
    ) {
      return new Response(null, { status: 403 });
    }
    const input = decode(await request.text());
    if (Option.isNone(input)) {
      return new Response(null, { status: 400 });
    }
    const visible = input.value.state === "playing" && input.value.track ? input.value : idle;
    await env.CURRENT.put(key, JSON.stringify({ ...visible, observed: Date.now() }), {
      expirationTtl: 90,
    });
    return new Response(null, { status: 204 });
  },
};
