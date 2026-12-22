import { Schema } from "effect";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { BandcampEvidence, BandcampUrl } from "../../apps/spotify/shared/bandcamp-labels";
import { PlayedLabels, playedLabelsKey } from "../../apps/spotify/shared/played-labels";
import { LibraryItem } from "../../packages/spotify-api/saved-library";
import { cloudRequest, musicBindings } from "./cloud-admin";

const root = join(homedir(), ".local/share/music-label-research");
const cooldownMs = Schema.decodeUnknownSync(
  Schema.Int.check(Schema.isBetween({ minimum: 120_000, maximum: 300_000 })),
)(Number(process.env.BANDCAMP_BATCH_COOLDOWN_MS ?? "300000"));
await mkdir(root, { recursive: true, mode: 0o700 });
const page = Schema.decodeUnknownSync(
  Schema.Struct({
    items: Schema.Array(LibraryItem),
    nextCursor: Schema.NullOr(Schema.String),
  }),
);
const observation = Schema.Struct({
  url: BandcampUrl,
  title: Schema.NonEmptyString,
  artist: Schema.NonEmptyString,
  about: Schema.String,
  credits: Schema.String,
  owner: Schema.String,
  ownerDescription: Schema.String,
  image: Schema.NullOr(Schema.String),
  checked: Schema.Int,
});
const parse = Schema.decodeUnknownSync(Schema.Array(observation));
const snapshot = join(root, "bandcamp-observations.json");
const previous = await readFile(snapshot, "utf8").catch((error: unknown) => {
  if (typeof error === "object" && error && "code" in error && error.code === "ENOENT") {
    return "[]";
  }
  throw error;
});
const seen = parse(JSON.parse(previous));
const evidenceRaw = await readFile(join(root, "bandcamp-evidence.json"), "utf8").catch(
  (error: unknown) => {
    if (typeof error === "object" && error && "code" in error && error.code === "ENOENT") {
      return '{"rows":[]}';
    }
    throw error;
  },
);
const evidence = Schema.decodeUnknownSync(Schema.fromJsonString(BandcampEvidence))(evidenceRaw);
const collected = new Set([...seen.map((row) => row.url), ...evidence.rows.map((row) => row.url)]);
const groups = new Map<string, Array<{ title: string; url: string; owner: string }>>();
for (const row of seen) {
  if (evidence.rows.some((item) => item.url === row.url && item.status !== "unknown")) {
    continue;
  }
  const rows = groups.get(row.artist) ?? [];
  rows.push({ title: row.title, url: row.url, owner: row.owner });
  groups.set(row.artist, rows);
}
await writeFile(
  join(root, "bandcamp-search-queue.json"),
  JSON.stringify(
    [...groups].map(([artist, releases]) => ({ artist, releases })),
    null,
    2,
  ),
  { mode: 0o600 },
);
const queue = new Set<string>();
const valid = Schema.decodeUnknownOption(BandcampUrl);
for (const kind of ["album", "track"]) {
  let cursor: string | null = null;
  const cursors = new Set<string>();
  do {
    const params = new URLSearchParams({ service: "bandcamp", kind });
    if (cursor) {
      params.set("cursor", cursor);
    }
    const response = await fetch(`https://music.guidefari.com/api/listening/saved?${params}`, {
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      throw Error("Saved library unavailable");
    }
    const data = page(await response.json());
    for (const item of data.items) {
      if (valid(item.url)._tag === "Some" && item.url) {
        queue.add(item.url);
      }
    }
    cursor = data.nextCursor;
    if (cursor && cursors.has(cursor)) {
      throw Error("Repeated library cursor");
    }
    if (cursor) {
      cursors.add(cursor);
    }
  } while (cursor);
}
const binding = (await musicBindings()).find((b) => b.name === "CURRENT")?.namespace_id;
if (!binding) {
  throw Error("Music storage missing");
}
const storage = `/storage/kv/namespaces/${binding}`;
const playedKeys = Schema.decodeUnknownSync(
  Schema.Struct({ result: Schema.Array(Schema.Struct({ name: Schema.String })) }),
)(await (await cloudRequest(`${storage}/keys?prefix=${playedLabelsKey}`)).json());
if (playedKeys.result.some((row) => row.name === playedLabelsKey)) {
  const { releases } = Schema.decodeUnknownSync(Schema.fromJsonString(PlayedLabels))(
    await (await cloudRequest(`${storage}/values/${playedLabelsKey}`)).text(),
  );
  for (const { label, url } of Object.values(releases)) {
    if (label === null && valid(url)._tag === "Some") {
      queue.add(url);
    }
  }
}
const remaining = [...queue].filter((url) => !collected.has(url));
await writeFile(
  join(root, "bandcamp-queue.json"),
  JSON.stringify({ total: queue.size, remaining }, null, 2),
  { mode: 0o600 },
);
const limit = Number(process.argv[2] ?? "3");
if (!Number.isInteger(limit) || limit < 0 || limit > 5) {
  throw Error("Use a batch size from 0 to 5");
}
const batch = remaining.slice(0, limit);
console.log({
  total: queue.size,
  collected: collected.size,
  remaining: remaining.length,
  batch: batch.length,
});
if (!batch.length) {
  process.exit(0);
}
const last = seen.reduce((at, row) => Math.max(at, row.checked), 0);
if (Date.now() - last < cooldownMs) {
  throw Error(`Browser collection cooling down; minimum ${cooldownMs / 1000}s between batches`);
}
const script = `
const out=[];
for(const url of ${JSON.stringify(batch)}){
  out.push(await withTab(url,p=>p.evaluate(()=>{
    const structured=[...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(node=>{
      try{return [JSON.parse(node.textContent)]}catch{return []}
    }).find(row=>row['@type']==='MusicAlbum'||row['@type']==='MusicRecording');
    return {
      url:location.origin+location.pathname,
      title:document.querySelector('#name-section h2')?.textContent?.trim()??'',
      artist:document.querySelector('#name-section h3')?.textContent?.replace(/^\\s*(?:from[\\s\\S]*?\\bby|by)\\s*/,'').trim()??'',
      about:document.querySelector('.tralbumData.tralbum-about')?.textContent?.trim()??'',
      credits:document.querySelector('.tralbumData.tralbum-credits')?.textContent?.trim()??'',
      owner:document.querySelector('#band-name-location .title')?.textContent?.trim()??'',
      ownerDescription:typeof structured?.publisher?.description==='string'?structured.publisher.description:'',
      image:document.querySelector('meta[property="og:image"]')?.content??null,
      checked:Date.now(),
    };
  })));
}
return out;
`;
const remote = "/Users/guidefari/.local/share/music-label-research";
const target = `${remote}/batch-${Date.now()}.json`;
const child = Bun.spawn(
  [
    "ssh",
    "-o",
    "BatchMode=yes",
    "-o",
    "ConnectTimeout=10",
    "guidefari@guides-macbook-pro.tail2afaf7.ts.net",
    `mkdir -p ${remote}; chmod 700 ${remote}; ardia browse script --close --out ${target}`,
  ],
  { stdin: new TextEncoder().encode(script), stdout: "pipe", stderr: "pipe" },
);
await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
if (await child.exited) {
  throw Error(`Browser read failed; inspect ${target} on the Mac before retrying`);
}
const read = Bun.spawn(
  ["ssh", "-o", "BatchMode=yes", "guidefari@guides-macbook-pro.tail2afaf7.ts.net", `cat ${target}`],
  { stdout: "pipe", stderr: "pipe" },
);
const body = await new Response(read.stdout).text();
if (await read.exited) {
  throw Error("Browser snapshot unavailable");
}
const rows = parse(JSON.parse(body));
if (rows.length !== batch.length || rows.some((row, i) => row.url !== batch[i])) {
  throw Error("Browser returned unexpected releases");
}
await writeFile(snapshot, JSON.stringify([...seen, ...rows], null, 2), { mode: 0o600 });
console.log({
  collected: collected.size + rows.length,
  remaining: remaining.length - rows.length,
  snapshot,
});
