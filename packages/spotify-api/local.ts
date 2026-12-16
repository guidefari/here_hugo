import { file, serve } from "bun";
import { musicJob } from "@here/telemetry/music";
import { join } from "node:path";
import { archiveSummary } from "./archive";
import { findArtwork } from "./artwork";
import { explorer } from "./explore";
import { archiveDirectory } from "./local-session";
import { playback } from "./playback";
import { sync } from "./sync";
import { catalogueAdmin } from "./catalogue-admin";
import { publishCatalogue } from "./publish-catalogue";

const assets = process.argv[2] ?? "apps/spotify/dist";
const database = join(archiveDirectory, "listening.sqlite");
const catalog = explorer(database, join(archiveDirectory, "supplement/supplement.sqlite"));
const port = 43_127;
const origin = `http://127.0.0.1:${port}`;
const playlists = catalogueAdmin(archiveDirectory, publishCatalogue);
const headers = {
  "Cache-Control": "private, no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' https://*.scdn.co https://image-cdn-ak.spotifycdn.com https://image-cdn-fa.spotifycdn.com; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
};

serve({
  maxRequestBodySize: 8192,
  hostname: "127.0.0.1",
  port,
  async fetch(request) {
    const url = new URL(request.url);
    if (
      request.headers.get("host") !== `127.0.0.1:${port}` ||
      (request.method !== "GET" &&
        !(request.method === "POST" && url.pathname.startsWith("/api/playlists/"))) ||
      (url.pathname.startsWith("/api/") &&
        ((request.headers.has("origin") && request.headers.get("origin") !== origin) ||
          request.headers.get("sec-fetch-site") === "cross-site"))
    ) {
      return new Response(null, { status: 403 });
    }
    const playlistResponse = await playlists.handle(request, origin);
    if (playlistResponse) {
      return playlistResponse;
    }
    if (url.pathname === "/api/explore") {
      const results = catalog.search(url.searchParams);
      return Response.json(results, { headers, status: results ? 200 : 400 });
    }
    const id = /^\/api\/artwork\/([a-zA-Z0-9]{22})$/.exec(url.pathname)?.[1];
    if (id) {
      const uri = `spotify:track:${id}`;
      const known = catalog.coverFor(uri);
      if (known === undefined) {
        return new Response(null, { status: 404, headers });
      }
      const image = known ?? (await findArtwork(id));
      if (!image || !/^https:\/\/i\.scdn\.co\/image\/[a-f0-9]+$/i.test(image)) {
        return new Response(null, { status: 404, headers });
      }
      if (!known) {
        catalog.remember(uri, image);
      }
      return new Response(null, {
        status: 302,
        headers: { ...headers, Location: image, "Cache-Control": "private, max-age=86400" },
      });
    }
    if (url.pathname === "/api/archive") {
      return Response.json(archiveSummary(database), { headers });
    }
    if (url.pathname === "/api/now-playing") {
      try {
        return Response.json(await playback((artist, album) => catalog.albumArt(artist, album)), {
          headers,
        });
      } catch {
        return Response.json({ state: "disconnected", track: null }, { headers });
      }
    }
    const icon =
      /^\/(favicon\.svg|favicon-32\.png|apple-touch-icon\.png|icon-(192|512)\.png|site\.webmanifest)$/.test(
        url.pathname,
      );
    if (
      url.pathname === "/" ||
      icon ||
      /^\/assets\/[\w.-]+\.(js|css|woff2|svg)$/.test(url.pathname)
    ) {
      const asset = file(join(assets, url.pathname === "/" ? "index.html" : url.pathname));
      if (await asset.exists()) {
        const hashed = /^\/assets\/[\w.-]+-[\w-]{8,}\./.test(url.pathname);
        const responseHeaders = new Headers(headers);
        if (hashed) {
          responseHeaders.set("Cache-Control", "private, max-age=31536000, immutable");
        }
        if (icon) {
          responseHeaders.set("Cache-Control", "private, max-age=3600");
        }
        if (url.pathname === "/site.webmanifest") {
          responseHeaders.set("Content-Type", "application/manifest+json");
        }
        return new Response(asset, { headers: responseHeaders });
      }
    }
    return new Response(null, { status: 404 });
  },
  error() {
    return new Response(null, { status: 500, headers });
  },
});

async function collect() {
  const job = musicJob("spotify.sync", "history");
  let ok = false;
  try {
    const stats = await sync(catalog.remember);
    ok = true;
    process.stdout.write(`Spotify: ${stats.added} new recent plays\n`);
  } catch {
    process.stderr.write("Spotify sync unavailable. Check spotuify authentication.\n");
  } finally {
    await job.finish(ok);
    setTimeout(() => void collect(), 15 * 60 * 1000);
  }
}

process.stdout.write(`${origin}\n`);
await collect();
