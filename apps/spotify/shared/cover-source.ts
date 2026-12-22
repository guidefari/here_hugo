import { appleArtwork, spotifyArtwork } from "./reminder-artwork";

export function isCoverSource(url: string): boolean {
  const parsed = URL.parse(url);
  if (!parsed || parsed.href !== url || /%(?:25|2e|2f|5c)/i.test(parsed.pathname)) {
    return false;
  }
  return (spotifyArtwork(url) ?? appleArtwork(url)) !== null;
}
