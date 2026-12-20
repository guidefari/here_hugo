import type { D1Database } from "@cloudflare/workers-types";
import { and, desc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Effect, Option, Schema } from "effect";
import { historySync, listeningPlays } from "../../../packages/spotify-api/history-schema";
import { notHidden } from "../../../packages/spotify-api/listening-d1";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import type { MusicTarget } from "../shared/reminders";
import { spotifyArtwork } from "../shared/reminder-artwork";
import { Playlist } from "../src/playlists";
import { listeningVisibility } from "./listening-visibility";
import { appleTarget } from "./apple-library";
import type { Store } from "./poll";
import {
  gbfmOrigin,
  providerReader,
  readGbfmAudio,
  readSpotifyEmbed,
  spotifyOrigin,
} from "./music-target-providers";
import type { MusicTargetFetch } from "./music-target-providers";

export interface MusicTargetEnv {
  readonly CURRENT: Store;
  readonly HISTORY?: D1Database;
  readonly fetch?: MusicTargetFetch;
}

const durationMs = 5000;
const displayText = Schema.String.check(
  Schema.isMaxLength(500),
  Schema.makeFilter((value) => value.trim().length > 0),
);
const validDisplay = Schema.is(Schema.Struct({ title: displayText, artistName: displayText }));
const spotifyPath =
  /^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(track|album|artist|playlist)\/([a-zA-Z0-9]{22})\/?$/;
const gbfmPath = /^\/(mixes|tracks)\/([a-zA-Z0-9][a-zA-Z0-9_-]{0,199})\/?$/;
const SpotifyKind = Schema.Literals(["track", "album", "artist", "playlist"]);
const spotifyKind = Schema.decodeUnknownOption(SpotifyKind);
type TargetIdentity =
  | { source: "spotify"; kind: typeof SpotifyKind.Type; id: string; url: string }
  | { source: "gbfm"; type: "mix" | "track"; slug: string; url: string };
const catalogue = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      playlists: Schema.Array(Playlist),
      hidden: Schema.optionalKey(Schema.Array(Schema.String)),
    }),
  ),
);

function parseMusicUrl(input: string): TargetIdentity | null {
  const value = input.trim();
  if (input.length > 4096 || value.includes("\\") || /\s/u.test(value)) {
    return null;
  }
  const parts = /^(https:\/\/[^/?#]+)(\/[^?#]*)/.exec(value);
  const origin = parts?.[1];
  const path = parts?.[2];
  if (!path) {
    return null;
  }

  if (origin === spotifyOrigin) {
    const match = spotifyPath.exec(path);
    const kind = spotifyKind(match?.[1]);
    const id = match?.[2];
    if (!id || Option.isNone(kind)) {
      return null;
    }
    return { source: "spotify", kind: kind.value, id, url: `${spotifyOrigin}/${kind.value}/${id}` };
  }
  if (origin === gbfmOrigin || origin === "https://www.goosebumps.fm") {
    const match = gbfmPath.exec(path);
    const collection = match?.[1];
    const slug = match?.[2];
    if (!slug || (collection !== "mixes" && collection !== "tracks")) {
      return null;
    }
    return {
      source: "gbfm",
      type: collection === "mixes" ? "mix" : "track",
      slug,
      url: `${gbfmOrigin}/${collection}/${slug}`,
    };
  }
  return null;
}

async function localTrack(
  binding: D1Database,
  uri: string,
  hidden: typeof ListeningVisibility.Type,
) {
  const db = drizzle(binding);
  const owner = db
    .select({ accountId: historySync.accountId })
    .from(historySync)
    .where(eq(historySync.source, "spotify"));
  const track = and(eq(listeningPlays.uri, uri), eq(listeningPlays.accountId, owner));
  const [row] = await db
    .select({ title: listeningPlays.title, artistName: listeningPlays.artist })
    .from(listeningPlays)
    .where(track)
    .orderBy(desc(listeningPlays.playedAt))
    .limit(1);

  if (!row || (!hidden.artists.length && !hidden.albums.length)) {
    return { row, excluded: false };
  }
  const [excluded] = await db
    .select({ uri: listeningPlays.uri })
    .from(listeningPlays)
    .where(and(track, sql`not (${sql.join(notHidden(hidden), sql` and `)})`))
    .limit(1);
  return { row, excluded: excluded !== undefined };
}

async function resolve(
  target: TargetIdentity,
  env: MusicTargetEnv,
  signal: AbortSignal,
): Promise<MusicTarget | null> {
  const read = providerReader(env.fetch ?? fetch, signal);
  if (target.source === "gbfm") {
    const audio = await readGbfmAudio(read, target.type, target.slug);
    return (
      audio && {
        source: "gbfm",
        kind: target.type === "track" ? "track" : "audio",
        url: target.url,
        ...audio,
      }
    );
  }

  const { kind, id, url } = target;
  const identity = { source: target.source, kind, providerId: id, url };
  if (kind === "playlist") {
    const published = catalogue(await env.CURRENT.get("catalogue:public"));
    if (Option.isNone(published) || published.value.hidden?.includes(id)) {
      return null;
    }
    const entry = published.value.playlists.find((playlist) => playlist.id === id);
    if (!entry || parseMusicUrl(entry.url)?.url !== url) {
      return null;
    }
    return {
      ...identity,
      title: entry.title,
      artistName: entry.owner,
      artworkUrl: spotifyArtwork(entry.artwork),
    };
  }

  const hidden = await Effect.runPromise(listeningVisibility(env.CURRENT), { signal });
  if (kind === "track") {
    const uri = `spotify:track:${id}`;
    if (!env.HISTORY || hidden.tracks.includes(uri) || signal.aborted) {
      return null;
    }
    const { row, excluded } = await localTrack(env.HISTORY, uri, hidden);
    if (excluded) {
      return null;
    }
    if (row) {
      const metadata = await readSpotifyEmbed(read, kind, id);
      return { ...identity, ...row, artworkUrl: metadata?.artworkUrl ?? null };
    }
  }

  const metadata = await readSpotifyEmbed(read, kind, id);
  if (!metadata || hidden.artists.includes(metadata.artistName)) {
    return null;
  }
  if (kind === "album" && hidden.albums.some(({ album }) => album === metadata.title)) {
    return null;
  }
  if (kind === "track" && hidden.albums.some(({ artist }) => artist === metadata.artistName)) {
    return null;
  }
  return { ...identity, ...metadata };
}

export async function resolveMusicTarget(
  url: string,
  env: MusicTargetEnv,
): Promise<MusicTarget | null> {
  if (url.startsWith("https://music.apple.com/")) {
    try {
      const hidden = await Effect.runPromise(listeningVisibility(env.CURRENT));
      const apple = await appleTarget(url, env.CURRENT, hidden, AbortSignal.timeout(durationMs));
      return validDisplay(apple) ? apple : null;
    } catch {
      return null;
    }
  }
  const target = parseMusicUrl(url);
  if (!target) {
    return null;
  }

  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<null>((stop) => {
    timeout = setTimeout(() => {
      controller.abort();
      stop(null);
    }, durationMs);
  });
  try {
    const result = await Promise.race([resolve(target, env, controller.signal), deadline]);
    return validDisplay(result) ? result : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
