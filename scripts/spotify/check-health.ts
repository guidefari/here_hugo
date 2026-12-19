import { musicJob } from "../../packages/telemetry/src/music";

async function healthy() {
  try {
    const response = await fetch("https://music.guidefari.com/api/health", {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    return response.status === 204;
  } catch {
    return false;
  }
}

const job = musicJob("spotify.health", "history");
const ok = (await healthy()) || (await healthy());
if (!(await job.finish(ok))) {
  throw new Error("Sentry health check delivery failed");
}
if (!ok) {
  throw new Error("Listening room unavailable or history sync is stale");
}
