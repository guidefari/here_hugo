import { LibraryAlbumRef } from "../../../packages/spotify-api/saved-library";
import { isCoverSource } from "../shared/cover-source";
import { coverWidths } from "../shared/cover-widths";

export type CoverSize = 300 | 640;

const coversPath = "/api/covers/";
const ownCdn = "https://cdn.goosebumps.fm";
const spotifyId = /^[a-zA-Z0-9]{22}$/;
const spotifyTrack = /^(?:spotify:track:|https:\/\/open\.spotify\.com\/track\/)([a-zA-Z0-9]{22})$/;
const spotifyAlbum = /^https:\/\/open\.spotify\.com\/album\/([a-zA-Z0-9]{22})$/;
const spotifyCoverSize = /(\/image\/ab67616d)(?:00001e02|0000b273|00004851)/;
const bandcampCoverSize = /^(https:\/\/f4\.bcbits\.com\/img\/a[0-9]+)_(?:2|5)\.jpg$/;

const isLocal = (source: string) =>
  /^\/(?![/\\])/.test(source) || source.startsWith("data:") || URL.parse(source)?.origin === ownCdn;

const sizedSource = (source: string, size: CoverSize) =>
  source
    .replace(spotifyCoverSize, size === 640 ? "$10000b273" : "$100001e02")
    .replace(bandcampCoverSize, size === 640 ? "$1_5.jpg" : "$1_2.jpg");

export function coverUrl(source: string | null | undefined, size: CoverSize = 300) {
  if (!source) {
    return null;
  }
  if (source.startsWith(coversPath)) {
    return source.replace(/([?&])size=(?:300|640)$/, `$1size=${size}`);
  }
  if (isLocal(source)) {
    return source;
  }
  return isCoverSource(source)
    ? `${coversPath}image?src=${encodeURIComponent(sizedSource(source, size))}&size=${size}`
    : null;
}

export function coverSet(cover: string) {
  if (!cover.startsWith(coversPath)) {
    return undefined;
  }
  const [path = "", query] = cover.split("?");
  const source = new URLSearchParams(query).get("src");
  const subject = source ? `src=${encodeURIComponent(sizedSource(source, 640))}&` : "";
  return coverWidths
    .map((width) => `${path}?${subject}size=${width}&format=webp ${width}w`)
    .join(", ");
}

export function albumCover(
  ref: { readonly service: string; readonly id: string } | null | undefined,
  size: CoverSize = 300,
) {
  return ref?.service === "spotify" && spotifyId.test(ref.id)
    ? `${coversPath}spotify/album/${ref.id}?size=${size}`
    : null;
}

export function trackCover(track: string | null | undefined, size: CoverSize = 300) {
  const id = track?.match(spotifyTrack)?.[1];
  return id ? `${coversPath}spotify/track/${id}?size=${size}` : null;
}

export function albumRefOf(url: string | null) {
  const id = url?.match(spotifyAlbum)?.[1];
  return id ? LibraryAlbumRef.make({ service: "spotify", id }) : null;
}

export function pickArt(
  art: string | null | undefined,
  albumRef: Parameters<typeof albumCover>[0],
  track: string | null | undefined,
) {
  return art && coverUrl(art) ? art : (albumCover(albumRef) ?? trackCover(track));
}
