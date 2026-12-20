import { Effect, Option, Schema } from "effect";
import { listeningLink } from "../../../packages/spotify-api/listening";

export const artworkLimits = { lookups: 20, concurrency: 4, deadlineMs: 4000 };
export const baseSubrequests = 2;
export const worstCaseSubrequests = baseSubrequests + artworkLimits.lookups;

export interface ArtworkLookup {
  readonly fetch: (
    input: string,
    init: { readonly signal: AbortSignal; readonly cf: object },
  ) => Promise<Response>;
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

async function resolve(uri: string, source: ArtworkLookup, signal: AbortSignal) {
  try {
    const response = await source.fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(uri)}`,
      { signal, cf },
    );
    const embed = decodeEmbed(response.ok ? await response.json() : null);
    return Option.isSome(embed) && imagePattern.test(embed.value.thumbnail_url)
      ? embed.value.thumbnail_url
      : null;
  } catch {
    return null;
  }
}

export function artworkFor(groups: ReadonlyArray<ReadonlyArray<string>>, source: ArtworkLookup) {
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
  return Effect.promise(async () => {
    const signal = AbortSignal.timeout(limits.deadlineMs);
    const results: Array<string | null> = targets.map(() => null);
    let next = 0;
    const work = async () => {
      while (!signal.aborted && next < targets.length) {
        const index = next++;
        const target = targets[index];
        if (target) {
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
