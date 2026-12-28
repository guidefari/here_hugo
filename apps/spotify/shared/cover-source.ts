import { appleArtwork, spotifyArtwork } from "./reminder-artwork";

const bandcampImage = /^https:\/\/f4\.bcbits\.com\/img\/a[1-9][0-9]{0,15}_(?:2|5)\.jpg$/;
export const isLabelImageSource = (url: string) =>
  /^https:\/\/f4\.bcbits\.com\/img\/[0-9]{1,16}_(?:10|21)\.(?:jpg|png)$/.test(url) ||
  /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)\/330px-\1(?:\.png)?$/.test(
    url,
  );

export function isCoverSource(url: string): boolean {
  const parsed = URL.parse(url);
  if (!parsed || parsed.href !== url || /%(?:25|2e|2f|5c)/i.test(parsed.pathname)) {
    return false;
  }
  return (
    bandcampImage.test(url) ||
    isLabelImageSource(url) ||
    (spotifyArtwork(url) ?? appleArtwork(url)) !== null
  );
}
