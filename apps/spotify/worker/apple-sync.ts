import { AppleListener } from "@planetaryescape/opensound/apple-effect";
import type { LibraryPage } from "@planetaryescape/opensound/apple-effect";
import { Effect, Option, Schema } from "effect";
import { musicJob } from "@here/telemetry/music";
import { appleFetch, grant, listener } from "./apple-client";
import { appleEntryKey, kinds, project, Row, Snapshot, snapshotKey } from "./apple-snapshot";
import type { Kind } from "./apple-snapshot";
import type { Store } from "./poll";
import type { Report } from "./monitor/collectors";
import { reportScan } from "./monitor/collectors";

const stage = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      region: Schema.String,
      total: Schema.Int,
      started: Schema.Int,
      rows: Schema.Array(Row),
    }),
  ),
);
const decodeSnapshot = Schema.decodeUnknownSync(Schema.fromJsonString(Snapshot));
const lastRun = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Int));
const hour = 3_600_000;

export async function syncApple(
  store: Store,
  kind: Kind,
  region: string,
  now: number,
  read: (offset: number) => Promise<LibraryPage>,
) {
  const key = snapshotKey(kind);
  const staging = `${key}:scan`;
  const pending = await store.get(staging);
  const state = pending ? stage(pending) : null;
  const first = await read(0);
  const total = first.total;
  if (
    total === undefined ||
    total < 0 ||
    (total === 0 && kind !== "playlist") ||
    (total > 0 && !first.items.length)
  ) {
    throw new Error("Missing Apple library total");
  }
  const head = first.items.map((item) => project(kind, region, item));
  const continuing =
    state &&
    state.region === region &&
    state.total === total &&
    now - state.started < (kind === "playlist" ? hour : 6 * hour) &&
    head.every(({ id }, i) => id === state.rows[i]?.id);
  const rows = continuing ? [...state.rows] : [];
  if (continuing) {
    rows.splice(0, head.length, ...head);
  }
  const seen = new Set(rows.map((row) => row.id));
  try {
    for (let page = 0; page < 6 && (rows.length < total || !page); page++) {
      const batch = rows.length ? await read(rows.length) : first;
      const end = rows.length + batch.items.length;
      if (
        (batch.total !== undefined && batch.total !== total) ||
        end > total ||
        (end < total && !batch.items.length) ||
        batch.nextOffset !== (end === total ? null : end)
      ) {
        throw new Error("Incomplete Apple library page");
      }
      for (const item of batch.items) {
        if (seen.has(item.id)) {
          throw new Error("Duplicate Apple library item");
        }
        seen.add(item.id);
        rows.push(project(kind, region, item));
      }
    }
    if (rows.length < total) {
      await store.put(
        staging,
        JSON.stringify({ region, total, started: continuing ? state.started : now, rows }),
        { expirationTtl: 6 * 3600 },
      );
      return "staged";
    }
    if (total > head.length) {
      const last = await read(0);
      if (
        last.total !== total ||
        last.items.length !== head.length ||
        last.items.some((item, i) => item.id !== head[i]?.id)
      ) {
        throw new Error("Apple library moved during scan");
      }
    }
  } catch (error) {
    if (state) {
      await store.delete?.(staging);
    }
    throw error;
  }
  const current = await store.get(key);
  const previous = current ? decodeSnapshot(current) : null;
  if (previous && previous.checked >= now) {
    return "current";
  }
  const previousSeen = previous
    ? new Map(previous.items.map((item) => [appleEntryKey(item), item.seenAt ?? null]))
    : null;
  const items = rows
    .flatMap((row) => {
      if (!row.entry) {
        return [];
      }
      if (!previousSeen) {
        return [row.entry];
      }
      const keyOf = appleEntryKey(row.entry);
      const seenAt = previousSeen.has(keyOf) ? previousSeen.get(keyOf) : now;
      return [typeof seenAt === "number" ? { ...row.entry, seenAt } : row.entry];
    })
    .sort((a, b) => a.title.localeCompare(b.title, "en"));
  await store.put(key, JSON.stringify(Snapshot.make({ checked: now, items })));
  await store.put(`${key}:completed`, JSON.stringify(now));
  if (state) {
    await store.delete?.(staging);
  }
  return "published";
}

export async function pollAppleLibrary(store: Store, now: number, report: Report) {
  const minute = Math.floor(now / 60_000);
  const auth = grant(await store.get("apple:grant"));
  if (Option.isNone(auth) || auth.value.expiry * 1000 <= now) {
    return;
  }
  const job = musicJob("apple.library", "snapshot");
  const due: Array<Kind> = ["playlist", "artist", "album", "track"];
  const start = Math.floor(minute / 5) % due.length;
  for (const kind of [...due.slice(start), ...due.slice(0, start)]) {
    const completed = lastRun(await store.get(`${snapshotKey(kind)}:completed`));
    if (
      Option.isSome(completed) &&
      now - completed.value < (kind === "playlist" ? hour / 2 : 12 * hour)
    ) {
      continue;
    }
    const result = await Effect.gen(function* () {
      const client = yield* AppleListener;
      const region = yield* client.storefront();
      return yield* Effect.tryPromise((signal) =>
        syncApple(store, kind, region, now, (offset) =>
          Effect.runPromise(client.libraryPage(kinds[kind], offset).pipe(appleFetch(fetch)), {
            signal,
          }),
        ),
      );
    }).pipe(
      Effect.provide(listener(auth.value)),
      appleFetch(fetch),
      Effect.timeout("45 seconds"),
      Effect.option,
      Effect.runPromise,
    );
    if (Option.isNone(result)) {
      await job.finish(false, "provider");
      return;
    }
    await job.finish(true);
    await reportScan(report, kind, result.value);
    return;
  }
}
