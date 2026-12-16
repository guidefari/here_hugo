import { Option, Schema } from "effect";
import { NowPlaying } from "../src/data";

interface Environment {
  readonly CURRENT: {
    get(key: string): Promise<string | null>;
    put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
  };
  readonly PUBLISH_KEY: string;
  readonly ASSETS: { fetch(request: Request): Promise<Response> };
}

const key = "playback";
const idle = { state: "idle", track: null };
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(NowPlaying));

export default {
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
      const state = current ? Option.getOrElse(decode(current), () => idle) : idle;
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
    await env.CURRENT.put(key, JSON.stringify(visible), { expirationTtl: 90 });
    return new Response(null, { status: 204 });
  },
};
