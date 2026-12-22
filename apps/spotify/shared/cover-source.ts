import { appleArtwork, spotifyArtwork } from "./reminder-artwork";

const bandcampImage = /^https:\/\/f4\.bcbits\.com\/img\/a[1-9][0-9]{0,15}_(?:2|5)\.jpg$/;

export function isCoverSource(url: string): boolean {
  const parsed = URL.parse(url);
  if (!parsed || parsed.href !== url || /%(?:25|2e|2f|5c)/i.test(parsed.pathname)) {
    return false;
  }
  return bandcampImage.test(url) || (spotifyArtwork(url) ?? appleArtwork(url)) !== null;
}
