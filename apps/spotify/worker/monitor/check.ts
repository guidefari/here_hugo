import { Schema } from "effect";

const State = Schema.Struct({
  at: Schema.Int,
  status: Schema.Literals(["healthy", "suspect", "down"]),
});
const decode = Schema.decodeUnknownSync(Schema.fromJsonString(State));
type State = typeof State.Type;
type Alert = "online" | "down" | "recovered";
export interface Monitor {
  read(): Promise<string | null>;
  save(value: string): Promise<void>;
  notify(alert: Alert, reason: string, at: number): Promise<void>;
}

export async function probe(
  path: "/" | "/api/health",
  send: (url: string, init: RequestInit) => Promise<Response>,
) {
  try {
    const response = await send(`https://music.guidefari.com${path}`, {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { "Cache-Control": "no-cache" },
    });
    if (path === "/api/health") {
      return response.status === 204;
    }
    return (
      response.status === 200 && (await response.text()).includes("<title>Listening room</title>")
    );
  } catch {
    return false;
  }
}

export async function check(monitor: Monitor, at: number, site: boolean, history: boolean) {
  const stored = await monitor.read();
  const previous = stored === null ? null : decode(stored);
  if (previous && at <= previous.at) {
    return;
  }
  const save = (status: State["status"]) => monitor.save(JSON.stringify({ at, status }));
  if (site && history) {
    if (previous?.status === "healthy") {
      return;
    }
    if (!previous) {
      await monitor.notify("online", "The homepage and history collection checks both passed.", at);
    } else if (previous.status === "down") {
      await monitor.notify(
        "recovered",
        `Both checks passed again after ${Math.round((at - previous.at) / 60_000)} minutes since the alert.`,
        at,
      );
    }
    await save("healthy");
    return;
  }
  if (previous?.status === "down") {
    return;
  }
  if (previous?.status !== "suspect" || at - previous.at > 120_000) {
    await save("suspect");
    return;
  }
  const failures = [];
  if (!site) {
    failures.push("The homepage did not return the listening room.");
  }
  if (!history) {
    failures.push(
      "The health endpoint is unavailable or Spotify has not synced successfully in 15 minutes.",
    );
  }
  await monitor.notify("down", failures.join(" "), at);
  await save("down");
}
