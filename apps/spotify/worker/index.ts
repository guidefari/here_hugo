import { Option, Schema } from "effect";
import { NowPlaying } from "../src/data";
import { poll } from "./poll";
import type { Store } from "./poll";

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
    try {
      await poll(env.CURRENT);
    } catch {
      throw new Error("Spotify synchronization failed");
    }
  },
  async fetch(request: Request, env: Environment) {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }
    if (pathname !== "/api/now-playing") {
      return new Response(null, { status: 403 });
    }
    if (request.method === "GET") {
      const current = await env.CURRENT.get(key);
      const saved = current ? Option.getOrUndefined(snapshot(current)) : undefined;
      const state =
        saved?.state === "playing" && saved.track && saved.observed > Date.now() - 90_000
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
