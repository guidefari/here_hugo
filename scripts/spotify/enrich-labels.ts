import { unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Schema } from "effect";
import {
  dueLabels,
  enrichLabelFacts,
  factsKey,
  readFacts,
} from "../../apps/spotify/worker/label-facts";
import type { FactsIndex } from "../../apps/spotify/worker/label-facts";
import { labelCandidates } from "../../apps/spotify/worker/record-labels";
import { LabelFacts, LabelLibrary, labelKey } from "../../apps/spotify/shared/labels";
import { metadataCatalogLayer } from "../../packages/spotify-api/catalog-client";

const namespaceTitle = "here-spotify-CurrentTrack-prod";
const longestPause = 30_000;
const flushEvery = 10;
const bandcampFile = ".cache/label-facts/bandcamp.json";
const file = join(tmpdir(), `label-facts-${process.pid}.json`);

async function cf(...args: ReadonlyArray<string>) {
  const child = Bun.spawn(["cf", ...args], { stdout: "pipe", stderr: "inherit" });
  const [output, code] = await Promise.all([new Response(child.stdout).text(), child.exited]);
  if (code) {
    throw new Error(`cf ${args.slice(0, 3).join(" ")} failed`);
  }
  return output;
}

const Namespaces = Schema.fromJsonString(
  Schema.Array(Schema.Struct({ id: Schema.String, title: Schema.String })),
);
const namespace = Schema.decodeUnknownSync(Namespaces)(await cf("kv", "namespaces", "list")).find(
  ({ title }) => title.startsWith(namespaceTitle),
);
if (!namespace) {
  throw new Error(`${namespaceTitle} not found`);
}
const namespaceId = namespace.id;

const values = new Map<string, string>();
const store = {
  get: async (key: string) => values.get(key) ?? null,
  put: async (key: string, value: string) => {
    values.set(key, value);
  },
};
const limited = {
  ...store,
  get: async (key: string) => {
    const raw = await store.get(key);
    if (!raw || !key.startsWith("catalog:limits:")) {
      return raw;
    }
    const limit = Schema.decodeUnknownSync(
      Schema.fromJsonString(
        Schema.Struct({ until: Schema.Int, next: Schema.Int, failures: Schema.Int }),
      ),
    )(raw);
    return JSON.stringify({ ...limit, until: Math.min(limit.until, Date.now() + longestPause) });
  },
};

const remote = async () => {
  const raw = await cf("kv", "keys", "get", factsKey, "--namespace-id", namespaceId);
  return readFacts({ get: async () => raw });
};

async function bandcamp() {
  const source = Bun.file(bandcampFile);
  return (await source.exists())
    ? Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Record(Schema.String, LabelFacts)))(
        await source.text(),
      )
    : {};
}

async function flush() {
  const [saved, local] = [await remote(), await readFacts(store)];
  const checked = { ...saved.checked };
  for (const [key, at] of Object.entries(local.checked)) {
    checked[key] = Math.max(at, checked[key] ?? 0);
  }
  const labels = { ...saved.labels, ...local.labels };
  for (const [key, facts] of Object.entries(await bandcamp())) {
    if (!labels[key]) {
      labels[key] = facts;
      checked[key] = Date.now();
    }
  }
  const retry = Object.fromEntries(
    Object.entries({ ...saved.retry, ...local.retry }).map(([key, at]) => [
      key,
      checked[key] === undefined ? at : 0,
    ]),
  );
  const merged: FactsIndex = { labels, checked, retry };
  await Bun.write(file, JSON.stringify(merged));
  await cf("kv", "keys", "put", factsKey, "--namespace-id", namespaceId, "--file", file);
  values.set(factsKey, JSON.stringify(merged));
  return merged;
}

const library = Schema.decodeUnknownSync(LabelLibrary)(
  await (await fetch("https://music.guidefari.com/api/listening/labels")).json(),
);
const candidates = labelCandidates(library.items);
const start = await remote();
values.set(factsKey, JSON.stringify(start));

const pause = Effect.gen(function* () {
  for (const scope of ["wikidata:sparql"]) {
    const raw = yield* Effect.promise(() => limited.get(`catalog:limits:v1:${scope}`));
    const until = raw ? Number(/"until":(\d+)/.exec(raw)?.[1] ?? 0) : 0;
    yield* Effect.sleep(Math.max(0, until - Date.now()));
  }
});

await flush();
if (process.argv.includes("--import-only")) {
  await unlink(file);
  process.exit(0);
}
for (const round of [1, 2]) {
  const index = await readFacts(store);
  const retry = Object.fromEntries(
    Object.entries(index.retry ?? {}).map(([key, at]) => [key, at > 0 ? 1 : 0]),
  );
  values.set(factsKey, JSON.stringify({ ...index, retry }));
  const due = dueLabels(candidates, { ...index, retry }, Date.now());
  console.log(`round ${round}: ${due.length} labels to look up`);
  for (const [position, candidate] of due.entries()) {
    await pause.pipe(
      Effect.andThen(enrichLabelFacts(limited, [candidate], Date.now(), 1)),
      Effect.provide(metadataCatalogLayer(limited)),
      Effect.runPromise,
    );
    if ((position + 1) % flushEvery === 0 || position === due.length - 1) {
      const saved = await flush();
      const sourced = candidates.filter(({ name }) => saved.labels[labelKey(name)]).length;
      console.log(`round ${round}: ${position + 1}/${due.length}, ${sourced} labels with facts`);
    }
  }
}
await unlink(file).catch(() => undefined);
