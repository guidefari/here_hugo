export type Moment = {
  readonly mediaMs: number;
  readonly clockMs: number;
  readonly audible: boolean;
};

export type Listen = {
  readonly id: string;
  readonly trackId: string;
  readonly startedAt: number;
  readonly durationMs: number;
  readonly listenedMs: number;
  readonly last: Moment;
};

export function trackIdOf(source: string) {
  const url = URL.parse(source);
  if (!url || !/(?:^|\.)(?:bandcamp\.com|bcbits\.com)$/.test(url.hostname)) {
    return null;
  }
  const id = url.searchParams.get("track_id") ?? url.pathname.split("/").at(-1) ?? "";
  return /^[1-9][0-9]{0,15}$/.test(id) ? id : null;
}

export function advance(listen: Listen, now: Moment): Listen {
  const played = Math.min(now.mediaMs - listen.last.mediaMs, now.clockMs - listen.last.clockMs);
  const heard = now.audible && listen.last.audible ? Math.max(0, played) : 0;
  return { ...listen, listenedMs: listen.listenedMs + heard, last: now };
}

const playThresholdMs = 30_000;

export const countsAt = (durationMs: number) =>
  durationMs > playThresholdMs ? playThresholdMs : null;

export function counts(listen: Pick<Listen, "durationMs" | "listenedMs">) {
  const needed = countsAt(Math.round(listen.durationMs));
  return needed !== null && Math.round(listen.listenedMs) >= needed;
}
