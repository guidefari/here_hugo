import { Option, Schema } from "effect";

export const spotifyOrigin = "https://open.spotify.com";
export const gbfmOrigin = "https://goosebumps.fm";
export const gbfmApiOrigin = "https://api.goosebumps.fm";

const maximumBodyBytes = 512 * 1024;
const spotifyImage =
  /^https:\/\/(?:i\.scdn\.co|[a-z0-9-]+\.spotifycdn\.com)\/image\/[0-9a-f]{40}$|^https:\/\/mosaic\.scdn\.co\/(?:300|640)\/(?:[0-9a-f]{40}){4}$/;

export type MusicTargetFetch = (url: string, init: RequestInit) => Promise<Response>;
type ReadProvider = (
  url: string,
  format: "text/html" | "application/json",
) => Promise<string | null>;

export function spotifyArtwork(value: string | null | undefined) {
  return value && value === value.trim() && spotifyImage.test(value) ? value : null;
}

const credit = Schema.Struct({ name: Schema.String });
const spotifyEmbed = Schema.Struct({
  id: Schema.String,
  uri: Schema.String,
  type: Schema.Literals(["track", "album", "artist"]),
  title: Schema.String,
  subtitle: Schema.optionalKey(Schema.String),
  artists: Schema.optionalKey(Schema.Array(credit)),
  visualIdentity: Schema.optionalKey(
    Schema.Struct({ image: Schema.Array(Schema.Struct({ url: Schema.String })) }),
  ),
});
const decodeSpotify = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      props: Schema.Struct({
        pageProps: Schema.Struct({
          state: Schema.Struct({ data: Schema.Struct({ entity: spotifyEmbed }) }),
        }),
      }),
    }),
  ),
);

const audio = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      id: Schema.String.check(Schema.isUUID()),
      type: Schema.Literals(["track", "mix"]),
      slug: Schema.String,
      draft: Schema.Literal(false),
      title: Schema.String,
      artists: Schema.optionalKey(Schema.Array(credit)),
      creators: Schema.optionalKey(Schema.Array(credit)),
      thumbnailUrl: Schema.NullOr(Schema.String),
    }),
  ),
);

const joinCredits = (credits: ReadonlyArray<{ readonly name: string }> | undefined) =>
  credits?.map(({ name }) => name).join(", ") || undefined;

export async function readSpotifyEmbed(
  read: ReadProvider,
  kind: "track" | "artist" | "album",
  id: string,
) {
  const html = await read(`${spotifyOrigin}/embed/${kind}/${id}`, "text/html");
  const data = html?.match(/<script id="__NEXT_DATA__" type="application\/json">([^<]+)<\/script>/);
  const parsed = decodeSpotify(data?.[1]);
  if (Option.isNone(parsed)) {
    return null;
  }

  const { entity } = parsed.value.props.pageProps.state.data;
  if (entity.type !== kind || entity.id !== id || entity.uri !== `spotify:${kind}:${id}`) {
    return null;
  }
  let artistName: string | undefined;
  switch (kind) {
    case "track":
      artistName = joinCredits(entity.artists);
      break;
    case "artist":
      artistName = entity.title;
      break;
    case "album":
      artistName = entity.subtitle;
      break;
  }
  if (!artistName) {
    return null;
  }
  return {
    title: entity.title,
    artistName,
    artworkUrl:
      entity.visualIdentity?.image.map(({ url }) => spotifyArtwork(url)).find(Boolean) ?? null,
  };
}

export async function readGbfmAudio(read: ReadProvider, type: "track" | "mix", slug: string) {
  const body = await read(`${gbfmApiOrigin}/api/content/audio/${type}/${slug}`, "application/json");
  const parsed = audio(body);
  if (Option.isNone(parsed) || parsed.value.type !== type || parsed.value.slug !== slug) {
    return null;
  }
  const { id, title, artists, creators, thumbnailUrl } = parsed.value;
  const art = thumbnailUrl && URL.parse(thumbnailUrl);
  const artworkUrl =
    art &&
    art.origin === "https://cdn.goosebumps.fm" &&
    !art.username &&
    !art.password &&
    /^\/user-content\/(?:public|music)\/[a-z0-9_.~/-]+$/i.test(art.pathname)
      ? `${art.origin}${art.pathname}`
      : spotifyArtwork(thumbnailUrl);
  return {
    entityId: id,
    title,
    artistName: joinCredits(artists) ?? joinCredits(creators) ?? "Artist not listed",
    artworkUrl,
  };
}

export function providerReader(fetchProvider: MusicTargetFetch, signal: AbortSignal): ReadProvider {
  return async (url, format) => {
    if (signal.aborted) {
      return null;
    }
    try {
      const response = await fetchProvider(url, {
        signal,
        redirect: "error",
        credentials: "omit",
        headers: { Accept: format },
      });
      if (
        signal.aborted ||
        !response.ok ||
        response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== format ||
        Number(response.headers.get("content-length")) > maximumBodyBytes
      ) {
        await response.body?.cancel();
        return null;
      }
      const reader = response.body?.getReader();
      if (!reader) {
        return null;
      }

      const cancel = () => reader.cancel().catch(() => undefined);
      const onAbort = () => void cancel();
      signal.addEventListener("abort", onAbort, { once: true });
      try {
        const decoder = new TextDecoder("utf-8", { fatal: true });
        let body = "";
        let size = 0;
        while (!signal.aborted) {
          const { done, value } = await reader.read();
          if (done) {
            return signal.aborted ? null : body + decoder.decode();
          }
          size += value.byteLength;
          if (size > maximumBodyBytes) {
            return null;
          }
          body += decoder.decode(value, { stream: true });
        }
        return null;
      } finally {
        signal.removeEventListener("abort", onAbort);
        await cancel();
        reader.releaseLock();
      }
    } catch {
      return null;
    }
  };
}
