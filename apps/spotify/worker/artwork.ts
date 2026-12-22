import { Effect, Option, Schema } from "effect";
import { listeningLink } from "../../../packages/spotify-api/listening";

export const artworkLimits = { lookups: 20, concurrency: 4, deadlineMs: 1200 };
export const baseSubrequests = 2;
export const worstCaseSubrequests = baseSubrequests + artworkLimits.lookups;

export interface ArtworkArchive {
  readonly read: (uri: string) => Promise<string | null>;
  readonly save: (uri: string, image: string) => void;
}

export interface ArtworkLookup {
  readonly fetch: (
    input: string,
    init: { readonly signal: AbortSignal; readonly cf: object },
  ) => Promise<Response>;
  readonly archive?: ArtworkArchive | undefined;
  readonly limits?: Partial<typeof artworkLimits>;
}

const imagePattern = /^https:\/\/(?:i\.scdn\.co|[a-z0-9-]+\.spotifycdn\.com)\/image\/[0-9a-f]{40}$/;
const Embed = Schema.Struct({ thumbnail_url: Schema.String });
const decodeEmbed = Schema.decodeUnknownOption(Embed);
const cf = {
  cacheEverything: true,
  cacheTtlByStatus: { "200-299": 2_592_000, "404": 3600, "500-599": 0 },
};

export function albumGroups(
  plays: ReadonlyArray<{ readonly uri: string; readonly artist: string; readonly album: string }>,
) {
  const groups = new Map<string, Array<string>>();
  for (const play of plays) {
    const key = JSON.stringify([play.artist, play.album]);
    groups.set(key, [...(groups.get(key) ?? []), play.uri]);
  }
  return [...groups.values()];
}

export type ArtworkResult =
  | { readonly status: "found"; readonly image: string }
  | { readonly status: "missing" }
  | { readonly status: "failed" };

export async function lookupArtwork(
  uri: string,
  fetcher: ArtworkLookup["fetch"],
  signal: AbortSignal,
): Promise<ArtworkResult> {
  try {
    const response = await fetcher(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(uri)}`,
      { signal, cf },
    );
    if (response.status === 400 || response.status === 404) {
      return { status: "missing" };
    }
    const embed = decodeEmbed(response.ok ? await response.json() : null);
    if (Option.isNone(embed)) {
      return { status: "failed" };
    }
    return imagePattern.test(embed.value.thumbnail_url)
      ? { status: "found", image: embed.value.thumbnail_url }
      : { status: "missing" };
  } catch {
    return { status: "failed" };
  }
}

async function resolve(uri: string, source: ArtworkLookup, signal: AbortSignal) {
  const result = await lookupArtwork(uri, (input, init) => source.fetch(input, init), signal);
  if (result.status !== "found") {
    return null;
  }
  source.archive?.save(uri, result.image);
  return result.image;
}

export function artworkFor(
  groups: ReadonlyArray<ReadonlyArray<string>>,
  source: ArtworkLookup,
  required = false,
) {
  const limits = { ...artworkLimits, ...source.limits };
  const seen = new Set<string>();
  const targets = groups
    .flatMap((uris) => {
      const link = uris.map(listeningLink).find((value) => value !== null);
      const id =
        link?.replace("https://open.spotify.com/track/", "spotify:track:") ??
        uris.find((value) => /^spotify:(album|artist):[a-zA-Z0-9]{22}$/.test(value));
      if (!id || seen.has(id)) {
        return [];
      }
      seen.add(id);
      return [{ id, uris }];
    })
    .slice(0, limits.lookups);
  // Track and album pages fall back to /api/covers, so only artists and required covers wait on Spotify.
  const mayWait = (id: string) => required || !source.archive || id.startsWith("spotify:artist:");
  return Effect.promise(async () => {
    const signal = AbortSignal.timeout(limits.deadlineMs);
    const results = await Promise.all(
      targets.map((target) => source.archive?.read(target.id).catch(() => null) ?? null),
    );
    let next = 0;
    const work = async () => {
      while (!signal.aborted && next < targets.length) {
        const index = next++;
        const target = targets[index];
        if (target && !results[index] && mayWait(target.id)) {
          results[index] = await resolve(target.id, source, signal);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(limits.concurrency, targets.length) }, work));
    return Object.fromEntries(
      targets.flatMap((target, index) => {
        const url = results[index];
        return url ? target.uris.map((uri) => [uri, url]) : [];
      }),
    );
  });
}
