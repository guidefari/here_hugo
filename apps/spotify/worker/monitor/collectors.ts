import { Effect, Match, Option, Schema } from "effect";
import { blockReader } from "./blocks";
import { checkIncident } from "./check";
import type { Monitor } from "./check";

const minute = 60_000;
const hour = 60 * minute;
const prefix = "collector:v1:";
const started = `${prefix}started`;
const timestamp = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Int));

interface Check {
  readonly name: string;
  readonly limit: number;
  readonly progress?: number;
}

const checks = {
  playback: { name: "Spotify playback", limit: 5 * minute },
  recent: { name: "Apple recent collection", limit: 5 * minute },
  likes: { name: "Spotify Liked Songs polling", limit: 75 * minute },
  spotify: { name: "Spotify rolling library checks", limit: 14 * 24 * hour, progress: 75 * minute },
  playlist: { name: "Apple public playlists", limit: hour, progress: 45 * minute },
  track: { name: "Apple songs", limit: 16 * hour, progress: 45 * minute },
  album: { name: "Apple albums", limit: 16 * hour, progress: 45 * minute },
  artist: { name: "Apple artists", limit: 16 * hour, progress: 45 * minute },
  evidence: { name: "Private listening calculations", limit: 30 * hour, progress: 30 * minute },
} satisfies Record<string, Check>;
type Collector = keyof typeof checks;
type Signal = Collector | "renewal";
type Marker = "complete" | "progress";
type Writer = { put(key: string, value: string): Promise<void> };
export type Report = ReturnType<typeof reporter>;

export function reportScan(
  report: Report,
  name: Collector,
  action: "staged" | "published" | "current" | "polled",
) {
  return Match.value(action).pipe(
    Match.when("staged", () => report(name, "progress")),
    Match.when("published", () => report(name)),
    Match.whenOr("current", "polled", () => undefined),
    Match.exhaustive,
  );
}

export function reporter(store: Writer | undefined, at: number) {
  return async (name: Signal, marker: Marker = "complete") => {
    if (!store) {
      return;
    }
    try {
      await store.put(`${prefix}${name}:${marker}`, JSON.stringify(at));
    } catch {
      await Effect.runPromise(Effect.logWarning("Collector checkpoint unavailable", { name }));
    }
  };
}

function time(values: ReadonlyMap<string, string | null>, key: string) {
  return Option.getOrUndefined(timestamp(values.get(key)));
}

function stale(
  values: ReadonlyMap<string, string | null>,
  key: string,
  check: Check,
  start: number,
  now: number,
) {
  const complete = time(values, `${key}:complete`);
  const progress = time(values, `${key}:progress`);
  const overdue = now - (complete ?? start) >= check.limit;
  const stalled =
    check.progress !== undefined &&
    progress !== undefined &&
    progress > (complete ?? 0) &&
    now - progress >= check.progress;
  return overdue || stalled;
}

export async function checkCollectors(
  store: Writer & {
    get(keys: Array<string>, options: { cacheTtl: number }): Promise<Map<string, string | null>>;
  },
  now: number,
  notify: Monitor["notify"],
  blocks = blockReader(null, now),
) {
  const keys = Object.keys(checks).flatMap((name) => [
    `${prefix}${name}:complete`,
    `${prefix}${name}:progress`,
    `${prefix}${name}:incident`,
  ]);
  const lookups = `${prefix}lookups`;
  const renewal = `${prefix}renewal`;
  const values = await store.get(
    [...keys, started, `${renewal}:complete`, `${renewal}:incident`, `${lookups}:incident`],
    {
      cacheTtl: 30,
    },
  );
  const start = time(values, started);
  if (start === undefined) {
    await store.put(started, JSON.stringify(now));
    return;
  }
  const assess = async (
    key: string,
    name: string,
    failed: boolean,
    blocked: string | null = null,
  ) => {
    const state = `${key}:incident`;
    await checkIncident(
      {
        read: async () => values.get(state) ?? null,
        save: (value) => store.put(state, value),
        notify,
      },
      now,
      failed
        ? `${name} needs attention. ${blocked ?? "Check the private collector checkpoints."}`
        : null,
      name,
    );
  };
  const blockFor = (name: string) => {
    if (name === "playback") {
      return blocks.describe("playback");
    }
    return name === "likes" || name === "spotify" ? blocks.describe("likes") : null;
  };
  const due = time(values, `${renewal}:complete`);
  const recent = time(values, `${prefix}recent:complete`);
  await Promise.all([
    ...Object.entries(checks).map(([name, check]) => {
      const key = prefix + name;
      return assess(key, check.name, stale(values, key, check, start, now), blockFor(name));
    }),
    assess(lookups, "Spotify album lookups", blocks.refused("catalog"), blocks.describe("catalog")),
    assess(renewal, "Apple Music authorization", due !== undefined && due >= (recent ?? 0)),
  ]);
}
