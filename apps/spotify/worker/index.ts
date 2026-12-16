import { Option, Schema } from "effect";
import { musicJob } from "@here/telemetry/music";
import { NowPlaying } from "../src/data";
import { poll } from "./poll";
import { connect } from "./connect";
import type { Store } from "./poll";
import { Catalogue } from "../src/playlists";
import { cataloguePage } from "../../../packages/spotify-api/catalogue-page";
import { Enrichment } from "../../../packages/spotify-api/playlist-enrichment";
import { applyEnrichment } from "../../../packages/spotify-api/apply-enrichment";

interface Environment {
  readonly CURRENT: Store;
  readonly PUBLISH_KEY?: string;
  readonly ASSETS: { fetch(request: Request): Promise<Response> };
}

const key = "playback";
const idle = { state: "idle", track: null };
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(NowPlaying));
const snapshot = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ ...NowPlaying.fields, observed: Schema.Number })),
);

export default {
  async scheduled(_event: unknown, env: Environment) {
    const job = musicJob("spotify.poll", "grant");
    try {
      await poll(env.CURRENT, undefined, job);
    } catch {
      await job.finish(false);
      throw new Error("Spotify synchronization failed");
    }
    await job.finish(true);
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
    if (pathname === "/api/auth/spotify/callback") {
      return connect(request, env.CURRENT);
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
