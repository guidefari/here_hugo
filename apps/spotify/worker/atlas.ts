import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Schema } from "effect";
import { ListeningCursor } from "../../../packages/spotify-api/listening";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import { readListeningArchive } from "../../../packages/spotify-api/listening-archive-d1";
import { atlasYears, decodeAtlas, liveFrom } from "../shared/atlas";
import type { Atlas } from "../shared/atlas";
import { listeningVisibility } from "./listening-visibility";
import type { Store } from "./poll";

export function visibleAtlas(data: Atlas, hidden: typeof ListeningVisibility.Type): Atlas {
  if (!hidden.tracks.length && !hidden.artists.length && !hidden.albums.length) {
    return data;
  }
  const tracks: Array<Atlas["tracks"][number]> = [];
  const ids = data.tracks.map((track) => {
    const [uri, , artist, album] = track;
    if (
      hidden.tracks.includes(uri) ||
      hidden.artists.includes(artist) ||
      hidden.albums.some((a) => a.artist === artist && a.album === album)
    ) {
      return -1;
    }
    return tracks.push(track) - 1;
  });
  const rows: Array<Atlas["rows"][number]> = [];
  for (const [at, id, ms, flags] of data.rows) {
    const index = ids[id];
    if (index !== undefined && index >= 0) {
      rows.push([at, index, ms, flags]);
    }
  }
  return { tracks, rows };
}

const cursor = Schema.decodeUnknownOption(Schema.fromJsonString(ListeningCursor));
const atlasCache = new Map<string, { raw: string; data: Atlas }>();
export async function readAtlas(store: Pick<Store, "get">, year: string) {
  if (!atlasYears.includes(year)) {
    return null;
  }
  const raw = await store.get(`atlas:v1:${year}`);
  if (!raw) {
    return null;
  }
  const cached = atlasCache.get(year);
  if (cached && cached.raw === raw) {
    return cached.data;
  }
  const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  const data = decodeAtlas(await new Response(stream).json());
  atlasCache.set(year, { raw, data });
  return data;
}
export async function atlasResponse(request: Request, store: Store, db?: D1Database) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const params = new URL(request.url).searchParams;
  const year = params.get("year") ?? "";
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers });
  }
  if (!atlasYears.includes(year) && year !== "live") {
    return new Response(null, { status: 400, headers });
  }
  try {
    const hidden = await Effect.runPromise(listeningVisibility(store));
    if (year === "live") {
      const raw = params.get("cursor");
      const decoded = raw === null ? null : cursor(raw);
      if (decoded?._tag === "None") {
        return new Response(null, { status: 400, headers });
      }
      if (!db) {
        return new Response(null, { status: 503, headers });
      }
      const page = await Effect.runPromise(
        readListeningArchive(db, {
          cursor: decoded?.value ?? null,
          hidden,
          now: Date.now(),
          since: liveFrom,
        }),
      );
      return Response.json(
        {
          tracks: page.recent.map((p) => [p.uri, p.title, p.artist, p.album]),
          rows: page.recent.map((p, i) => [p.playedAt, i, null, 0]),
          next: page.nextCursor,
        } satisfies Atlas,
        { headers },
      );
    }
    const data = await readAtlas(store, year);
    if (!data) {
      return new Response(null, { status: 503, headers });
    }
    return Response.json(visibleAtlas(data, hidden), { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
