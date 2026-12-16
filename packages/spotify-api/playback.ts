import { Schema } from "effect";
import { spotuifyAccess } from "./local-session";
import { nowPlaying } from "./spotify";

const music = `const app = Application("com.apple.Music");
function playing() {
  if (!app.running() || app.playerState() !== "playing") return null;
  const item = app.currentTrack();
  return {title:item.name(), artist:item.artist() || "", album:item.album() || ""};
}
JSON.stringify(playing())`;
const decode = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.NullOr(
      Schema.Struct({
        title: Schema.NonEmptyString,
        artist: Schema.String,
        album: Schema.String,
      }),
    ),
  ),
);

async function appleTrack() {
  if (process.platform !== "darwin") {
    return null;
  }
  const proc = Bun.spawn(["/usr/bin/osascript", "-l", "JavaScript", "-e", music], {
    stdout: "pipe",
    stderr: "ignore",
    timeout: 3500,
  });
  const output = await new Response(proc.stdout).text();
  if ((await proc.exited) !== 0) {
    throw new Error("Music unavailable");
  }
  return decode(output);
}

export async function playback(art: (artist: string, album: string) => string | null) {
  const spotify = await Promise.resolve()
    .then(() => nowPlaying(spotuifyAccess()))
    .catch(() => null);
  if (spotify?.state !== "playing") {
    const track = await appleTrack().catch(() => null);
    if (track) {
      return {
        service: "Apple Music",
        state: "playing",
        track: { ...track, url: null, artwork: art(track.artist, track.album) },
      };
    }
  }
  return spotify ? { ...spotify, service: "Spotify" } : { state: "disconnected", track: null };
}
