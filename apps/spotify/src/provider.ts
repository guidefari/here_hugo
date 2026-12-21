import { Match } from "effect";

export function providerName(url: string | null) {
  if (!url) {
    return null;
  }
  try {
    return Match.value(new URL(url).hostname).pipe(
      Match.when("open.spotify.com", () => "Spotify"),
      Match.when("music.apple.com", () => "Apple Music"),
      Match.whenOr("tidal.com", "listen.tidal.com", () => "TIDAL"),
      Match.when(
        (host) => host === "bandcamp.com" || host.endsWith(".bandcamp.com"),
        () => "Bandcamp",
      ),
      Match.orElse((host) => host),
    );
  } catch {
    return null;
  }
}
