import { Option, Schema } from "effect";
import { musicJob } from "@here/telemetry/music";
import { NowPlaying } from "../src/data";
import { poll } from "./poll";
import { collectLikes } from "./likes";
import { pollApple, recentAppleTrack } from "./apple";
import { pollAppleLibrary } from "./apple-sync";
import { deriveEvidence } from "./evidence";
import { atlasResponse } from "./atlas";
import { connect } from "./connect";
import type { Store } from "./poll";
import { Catalogue } from "../src/playlists";
import { cataloguePage } from "../../../packages/spotify-api/catalogue-page";
import { Enrichment } from "../../../packages/spotify-api/playlist-enrichment";
import { applyEnrichment } from "../../../packages/spotify-api/apply-enrichment";
import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Layer } from "effect";
import { collectHistory } from "../../../packages/spotify-api/history";
import { historyStore } from "../../../packages/spotify-api/history-d1";
import { spotifyHistory } from "../../../packages/spotify-api/history-spotify";
import { listening } from "./listening";
import { listeningArchive } from "./listening-archive";
import { savedLibrary } from "./saved-library";
import { historyHealth } from "../../../packages/spotify-api/history-health";
import { listeningEntities } from "./listening-entities";
import { listeningVisibility } from "./listening-visibility";
import { hiddenListeningTrack } from "../../../packages/spotify-api/listening";
import { cleanupListener, handleListener } from "./listener";
import type { ListenerEnv } from "./listener/config";

interface Environment extends ListenerEnv {
  readonly CURRENT: Store;
  readonly PUBLISH_KEY?: string;
  readonly HISTORY?: D1Database;
  readonly ASSETS: { fetch(request: Request): Promise<Response> };
}

const key = "playback";
const idle = { state: "idle", track: null };
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(NowPlaying));
const snapshot = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ ...NowPlaying.fields, observed: Schema.Number })),
);

export default {
  async scheduled(event: { readonly scheduledTime: number }, env: Environment) {
    const job = musicJob("spotify.poll", "grant");
    let playbackOk = false;
    try {
      await poll(env.CURRENT, undefined, job);
      playbackOk = true;
    } finally {
      await job.finish(playbackOk);
      if (env.LISTENER_STATE && Math.floor(event.scheduledTime / 60_000) % 60 === 17) {
        try {
          await cleanupListener(env);
        } catch {
          await Effect.runPromise(Effect.logWarning("Listener session cleanup failed"));
        }
      }
      if (env.HISTORY && Math.floor(event.scheduledTime / 60_000) % 5 === 3) {
        try {
          await collectLikes(env.CURRENT, env.HISTORY, event.scheduledTime);
        } catch {
          await Effect.runPromise(Effect.logWarning("Spotify Liked Songs sync failed"));
        }
      }
      await pollApple(env.CURRENT, event.scheduledTime, env.HISTORY).catch(() =>
        Effect.runPromise(Effect.logWarning("Apple recent poll failed")),
      );
      await pollAppleLibrary(env.CURRENT, event.scheduledTime).catch(() =>
        Effect.runPromise(Effect.logWarning("Apple library sync failed")),
      );
      if (Math.floor(event.scheduledTime / 60_000) % 5 === 4) {
        const evidence = musicJob("listening.evidence", "history");
        try {
          const action = await deriveEvidence(env.CURRENT, event.scheduledTime);
          if (action === "indexed" || action === "counted") {
            await evidence.finish(true);
          }
        } catch {
          await evidence
            .finish(false, "storage")
            .catch(() => Effect.runPromise(Effect.logWarning("Listening evidence unavailable")));
        }
      }
      if (env.HISTORY && Math.floor(event.scheduledTime / 60_000) % 5 === 0) {
        const history = musicJob("spotify.history", "history");
        const result = await collectHistory({ id: crypto.randomUUID(), now: Date.now }).pipe(
          Effect.provide(Layer.merge(historyStore(env.HISTORY), spotifyHistory(env.CURRENT))),
          Effect.catchTag("HistoryFailure", (failure) =>
            Effect.logWarning("Spotify history collection needs attention").pipe(
              Effect.annotateLogs({ kind: failure.kind }),
              Effect.as({ status: "failed", reason: failure.kind }),
            ),
          ),
          Effect.runPromise,
        );
        if (result.status !== "busy") {
          const sent = await history.finish(
            result.status === "collected",
            "reason" in result ? result.reason : undefined,
          );
          if (!sent) {
            await Effect.runPromise(Effect.logWarning("History telemetry delivery failed"));
          }
        }
      }
    }
  },
  async fetch(
    request: Request,
    env: Environment,
    ctx?: { waitUntil(task: Promise<boolean>): void },
  ) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (!pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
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
    if (pathname === "/api/listening/history") {
      return atlasResponse(request, env.CURRENT, env.HISTORY);
    }
    if (pathname === "/api/listening/archive") {
      return listeningArchive(request, env.HISTORY, env.CURRENT, Date.now(), {
        fetch: (input, init) => fetch(input, init),
      });
    }
    if (pathname === "/api/listening/saved") {
      return savedLibrary(request, env.HISTORY, env.CURRENT, {
        fetch: (input, init) => fetch(input, init),
      });
    }
    if (pathname === "/api/listening/entities") {
      return listeningEntities(request, env.HISTORY, env.CURRENT, Date.now(), {
        fetch: (input, init) => fetch(input, init),
      });
    }
    if (pathname === "/api/listening") {
      return listening(request, env.HISTORY, env.CURRENT, Date.now(), {
        fetch: (input, init) => fetch(input, init),
      });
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
      const state =
        saved?.state === "playing" && saved.track && fresh
          ? { service: saved.service, state: saved.state, track: saved.track }
          : idle;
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
      return Response.json(state, { headers: { "Cache-Control": "no-store" } });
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
