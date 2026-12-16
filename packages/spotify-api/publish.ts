import { spotuifyAccess } from "./local-session";
import { nowPlaying } from "./spotify";

const key = process.env.SPOTIFY_PUBLISH_KEY;
if (!key) {
  throw new Error("SPOTIFY_PUBLISH_KEY is required for the public now-playing feed");
}

async function publish() {
  const current = await nowPlaying(spotuifyAccess()).catch(() => null);
  const snapshot = current?.state === "playing" ? current : { state: "idle", track: null };
  const response = await fetch("https://spotify.guidefari.com/api/now-playing", {
    method: "PUT",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(snapshot),
  });
  if (response.status !== 204) {
    throw new Error("Public feed rejected the snapshot");
  }
}

for (;;) {
  try {
    await publish();
  } catch {
    process.stderr.write("Now-playing update failed\n");
  }
  await Bun.sleep(30_000);
}
