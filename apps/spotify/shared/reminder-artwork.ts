const spotifyImage =
  /^https:\/\/(?:i\.scdn\.co|[a-z0-9-]+\.spotifycdn\.com)\/image\/[0-9a-f]{40}$|^https:\/\/mosaic\.scdn\.co\/(?:300|640)\/(?:[0-9a-f]{40}){4}$/;

export function spotifyArtwork(value: string | null | undefined) {
  return value && value === value.trim() && spotifyImage.test(value) ? value : null;
}

export function appleArtwork(value: string | null | undefined) {
  return value && /^https:\/\/[a-z0-9-]+\.mzstatic\.com\/image\/[a-zA-Z0-9_.%/-]+$/.test(value)
    ? value
    : null;
}

export function reminderArtwork(value: string | null) {
  const art = value && URL.parse(value);
  return art &&
    art.origin === "https://cdn.goosebumps.fm" &&
    !art.username &&
    !art.password &&
    /^\/user-content\/(?:public|music)\/[a-z0-9_.~/-]+$/i.test(art.pathname)
    ? `${art.origin}${art.pathname}`
    : (spotifyArtwork(value) ?? appleArtwork(value));
}
