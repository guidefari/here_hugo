import { file, serve } from "bun";
import { join } from "node:path";
import { archiveSummary } from "./archive";
import { explorer } from "./explore";
import { archiveDirectory, spotuifyAccess } from "./local-session";
import { nowPlaying } from "./spotify";
import { sync } from "./sync";

const assets = process.argv[2] ?? "apps/spotify/dist";
const database = join(archiveDirectory, "listening.sqlite");
const catalog = explorer(database, join(archiveDirectory, "supplement/supplement.sqlite"));
const port = 43_127;
const origin = `http://127.0.0.1:${port}`;
const headers = {
  "Cache-Control": "private, no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' https://*.scdn.co; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
};

serve({
  hostname: "127.0.0.1",
  port,
  async fetch(request) {
    const url = new URL(request.url);
    if (
      request.headers.get("host") !== `127.0.0.1:${port}` ||
      request.method !== "GET" ||
      (url.pathname.startsWith("/api/") &&
        ((request.headers.has("origin") && request.headers.get("origin") !== origin) ||
          request.headers.get("sec-fetch-site") === "cross-site"))
    ) {
      return new Response(null, { status: 403 });
    }
    if (url.pathname === "/api/explore") {
      const results = catalog.search(url.searchParams);
      return Response.json(results, { headers, status: results ? 200 : 400 });
    }
    if (url.pathname === "/api/archive") {
      return Response.json(archiveSummary(database), { headers });
    }
    if (url.pathname === "/api/now-playing") {
      try {
        return Response.json(await nowPlaying(spotuifyAccess()), { headers });
      } catch {
        return Response.json({ state: "disconnected", track: null }, { headers });
      }
    }
    if (url.pathname === "/" || /^\/assets\/[\w.-]+\.(js|css|woff2|svg)$/.test(url.pathname)) {
      const asset = file(join(assets, url.pathname === "/" ? "index.html" : url.pathname));
      if (await asset.exists()) {
        return new Response(asset, { headers });
      }
    }
    return new Response(null, { status: 404 });
  },
  error() {
    return new Response(null, { status: 500, headers });
  },
});

async function collect() {
  try {
    const stats = await sync(catalog.remember);
    process.stdout.write(`Spotify: ${stats.added} new recent plays\n`);
  } catch {
    process.stderr.write("Spotify sync unavailable. Check spotuify authentication.\n");
  } finally {
    setTimeout(() => void collect(), 15 * 60 * 1000);
  }
}

process.stdout.write(`${origin}\n`);
await collect();
