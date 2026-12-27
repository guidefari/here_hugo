import { Option, Schema } from "effect";
import type { ArtworkLookup } from "./artwork";
import { musicJob } from "@here/telemetry/music";
import { NowPlaying } from "../src/data";
import { recentAppleTrack } from "./apple";
import { scheduled } from "./scheduled";
import { atlasResponse } from "./atlas";
import { historyQuery } from "./history-query";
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
import { recentlySaved } from "./recently-saved";
import { onThisDay } from "./on-this-day";
import { rediscovery } from "./rediscovery";
import { listeningEntities } from "./listening-entities";
import { listeningVisibility } from "./listening-visibility";
import { loadLikeAssociations, playRefs } from "./listening-refs";
import { hiddenListeningTrack } from "../../../packages/spotify-api/listening";
import { handleListener } from "./listener";
import type { ListenerEnv } from "./listener/config";
import { ownerPlayer } from "./owner-player";
import type { OwnerPlayerEnv } from "./owner-player";
import { createHotStore, edgeCached, isLiveKv, memoizeByRaw } from "./hot-cache";
import { ownerTagsResponse } from "./owner-tags";
import { tagLibraryItems } from "./library-tags";

interface Environment extends ListenerEnv, BandcampEnv, OwnerPlayerEnv {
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
const decodeCatalogue = memoizeByRaw(Schema.decodeUnknownOption(Schema.fromJsonString(Catalogue)));
const decodeEnrichment = memoizeByRaw(
  Schema.decodeUnknownOption(Schema.fromJsonString(Enrichment)),
);

function hashText(value: string) {
  let hash = 2_166_136_261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16_777_619);
  }
  return (hash >>> 0).toString(36);
}

async function visibilityStamp(store: Store) {
  const raw = await store.get("listening:hidden").catch(() => null);
  return raw === null ? "0" : hashText(raw);
}

function edgeTtl(pathname: string, url: URL, now: number): number {
  if (pathname === "/api/listening/on-this-day" || pathname === "/api/listening/rediscovery") {
    return 3600;
  }
  if (
    pathname === "/api/listening/credit-names" ||
    pathname === "/api/listening/forgotten" ||
    pathname === "/api/listening/recently-saved"
  ) {
    return 300;
  }
  if (pathname === "/api/listening/history/query") {
    const period = Number(url.searchParams.get("period") ?? "0");
    const currentYear = new Date(now).getUTCFullYear();
    const targetYear = period > 9999 ? Math.floor(period / 100) : period;
    return targetYear > 0 && targetYear < currentYear ? 3600 : 120;
  }
  if (pathname === "/api/playlists") {
    return 0;
  }
  if (pathname === "/api/listening/labels") {
    return 120;
  }
  if (pathname === "/api/listening") {
    return 45;
  }
  if (pathname === "/api/listening/archive") {
    return 15;
  }
  if (pathname === "/api/listening/timeline") {
    const day = url.searchParams.get("day") ?? "";
    const yesterday = new Date(now - 86_400_000).toISOString().slice(0, 10);
    return day && day < yesterday ? 3600 : 15;
  }
  if (pathname === "/api/listening/entities") {
    const month = url.searchParams.get("month") ?? "";
    const currentMonth = new Date(now).toISOString().slice(0, 7);
    return month && month < currentMonth ? 300 : 45;
  }
  if (pathname === "/api/listening/saved") {
    return 0;
  }
  if (
    pathname === "/api/listening/recording" ||
    pathname === "/api/listening/library/album" ||
    pathname === "/api/listening/library/artist" ||
    pathname === "/api/listening/library/credit"
  ) {
    return 60;
  }
  return 0;
}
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
    const liveKv = isLiveKv(env.CURRENT);
    const current = liveKv ? createHotStore(env.CURRENT, { kvEdgeTtl: true }) : env.CURRENT;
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
      return bandcamp(request, { ...env, CURRENT: current }, Date.now());
    }
    if (pathname === "/api/owner/player" || pathname.startsWith("/api/owner/player/")) {
      return ownerPlayer(request, { ...env, CURRENT: env.CURRENT }, Date.now());
    }
    if (pathname === "/api/owner/tags") {
      return ownerTagsResponse(request, env);
    }
    if (pathname === "/api/health") {
      return historyHealth(request, env.HISTORY, Date.now());
    }
    if (pathname === "/api/auth/spotify/callback") {
      return connect(request, current);
    }
    if (pathname.startsWith("/api/listener/") || pathname.startsWith("/api/auth/gbfm/")) {
      if (env.LISTENER_STATE) {
        return handleListener(request, { ...env, CURRENT: current });
      }
      return Response.json(
        { kind: "unavailable" },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    const now = Date.now();
    const cached = async (produce: () => Response | Promise<Response>) => {
      const ttlSeconds = liveKv && request.method === "GET" ? edgeTtl(pathname, url, now) : 0;
      if (ttlSeconds <= 0) {
        return produce();
      }
      const v = await visibilityStamp(current);
      const dayKey =
        pathname === "/api/listening/forgotten" || pathname === "/api/listening/rediscovery"
          ? `&d=${new Date(now).toISOString().slice(0, 10)}`
          : "";
      const cacheKey = `https://music-edge.invalid${pathname}${url.search}${url.search ? "&" : "?"}v=${v}${dayKey}`;
      return edgeCached({ cacheName: "music-api-v1", cacheKey, ttlSeconds, ctx }, produce);
    };
    if (pathname === "/api/listening/history/summary") {
      return historySummary(request, current);
    }
    if (pathname === "/api/listening/history/query") {
      return cached(() => historyQuery(request, current, env.HISTORY));
    }
    if (pathname === "/api/listening/history") {
      return atlasResponse(request, current, env.HISTORY);
    }
    if (pathname === "/api/listening/labels") {
      return cached(() => labelLibrary(request, current, env.HISTORY));
    }
    if (pathname === "/api/listening/recording") {
      return cached(() =>
        observeRequest("listening.recording", ctx, () =>
          recording(request, env.HISTORY, current, now, {
            fetch: (input, init) => fetch(input, init),
          }),
        ),
      );
    }
    if (pathname === "/api/listening/timeline") {
      return cached(() =>
        observeRequest("listening.timeline", ctx, () =>
          listeningTimeline(request, env.HISTORY, current, now, artwork),
        ),
      );
    }
    if (pathname === "/api/listening/archive") {
      return cached(() => listeningArchive(request, env.HISTORY, current, now, artwork));
    }
    if (pathname === "/api/listening/saved") {
      return cached(() => savedLibrary(request, env.HISTORY, current, artwork));
    }
    if (pathname === "/api/listening/library/album") {
      return cached(() => libraryAlbum(request, current, env.HISTORY));
    }
    if (pathname === "/api/listening/library/artist") {
      return cached(() => libraryArtist(request, current));
    }
    if (pathname === "/api/listening/library/credit") {
      return cached(() => libraryCredit(request, env.HISTORY, current));
    }
    if (pathname === "/api/listening/credit-names") {
      return cached(() => creditNames(request, current));
    }
    if (pathname === "/api/listening/entities") {
      return cached(() => listeningEntities(request, env.HISTORY, current, now, artwork));
    }
    if (pathname === "/api/listening/forgotten") {
      return cached(() => forgottenAlbums(request, current, now));
    }
    if (pathname === "/api/listening/recently-saved") {
      return cached(() => recentlySaved(request, env.HISTORY, current, now));
    }
    if (pathname === "/api/listening/on-this-day") {
      return cached(() => onThisDay(request, current, now));
    }
    if (pathname === "/api/listening/rediscovery") {
      return cached(() => rediscovery(request, current, now));
    }
    if (pathname === "/api/listening") {
      return cached(() => listening(request, env.HISTORY, current, now, artwork));
    }
    if (pathname === "/api/playlists" && request.method === "GET") {
      return cached(async () => {
        const headers = { "Cache-Control": "no-store" };
        const [raw, extra] = await Promise.all([
          current.get("catalogue:public"),
          current.get("catalogue:enrichment").catch(() => null),
        ]);
        const value = raw === null ? Option.none() : decodeCatalogue(raw);
        if (Option.isNone(value)) {
          return new Response(null, { status: 503, headers });
        }
        const enrichment = extra ? decodeEnrichment(extra) : Option.none();
        let catalogue = Option.isSome(enrichment)
          ? applyEnrichment(value.value, enrichment.value)
          : value.value;
        if (env.HISTORY) {
          const items = catalogue.playlists.map((p) => ({
            title: p.title,
            artist: "",
            album: "",
            url: p.url,
            savedAt: null,
          }));
          const tagged = await tagLibraryItems(
            items,
            { service: "spotify", kind: "playlist" },
            current,
            env.HISTORY,
          ).pipe(Effect.option, Effect.runPromise);
          if (Option.isSome(tagged)) {
            catalogue = {
              ...catalogue,
              playlists: catalogue.playlists.map((p, index) => {
                const tags = tagged.value[index]?.tags;
                return tags ? { ...p, tags } : p;
              }),
            };
            catalogue = {
              ...catalogue,
              tagRevision: hashText(JSON.stringify(tagged.value.map((item) => item.tags))),
            };
          }
        }
        const page = cataloguePage(catalogue, url.searchParams);
        return Response.json(page.data, { status: page.status, headers });
      });
    }
    if (pathname !== "/api/now-playing") {
      return new Response(null, { status: 403 });
    }
    if (request.method === "GET") {
      const job = musicJob("spotify.feed", "snapshot");
      const rawCurrent = await current.get(key).catch(() => undefined);
      const saved = rawCurrent ? Option.getOrUndefined(snapshot(rawCurrent)) : undefined;
      const fresh = !!saved && saved.observed > Date.now() - 90_000;
      ctx?.waitUntil(job.finish(rawCurrent !== undefined && (!rawCurrent || !!saved)));
      if (rawCurrent === undefined) {
        return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
      const spotify =
        saved?.state === "playing" && saved.track && fresh
          ? { service: saved.service, state: saved.state, track: saved.track }
          : idle;
      const [state, visibility] = await Promise.all([
        latestPlayback(
          current,
          { current: spotify, playing: spotify !== idle, since: saved?.since },
          Date.now(),
        ),
        listeningVisibility(current).pipe(Effect.option, Effect.runPromise),
      ]);
      if (Option.isNone(visibility)) {
        return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
      if (state.track && hiddenListeningTrack(state.track, visibility.value)) {
        return Response.json(idle, { headers: { "Cache-Control": "no-store" } });
      }
      if (!state.track && url.searchParams.get("recent") === "apple") {
        const recentApple = await recentAppleTrack(current, visibility.value, Date.now());
        if (recentApple) {
          return Response.json(
            { ...idle, recentApple },
            { headers: { "Cache-Control": "no-store" } },
          );
        }
      }
      const body = await playbackRefs(state, current, visibility.value);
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
