import { Schema } from "effect";
import { Window } from "happy-dom";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import {
  LabelDirectory,
  LabelFacts,
  LabelImage,
  LabelImages,
  labelKey,
} from "../../apps/spotify/shared/labels";

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: {
    output: { type: "string", default: ".cache/label-images/images.json" },
    limit: { type: "string", default: "30" },
  },
});
const limit = Schema.decodeUnknownSync(
  Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 200 })),
)(Number(values.limit));
const facts = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.NullOr(LabelFacts)));
const profiles = new Map<string, Set<string>>();
for (const file of positionals) {
  const rows = facts(await Bun.file(file).json());
  for (const [key, fact] of Object.entries(rows)) {
    for (const link of fact?.links ?? []) {
      if (/^https:\/\/[a-z0-9-]+\.bandcamp\.com\/$/.test(link.url)) {
        const keys = profiles.get(link.url) ?? new Set<string>();
        keys.add(labelKey(key));
        profiles.set(link.url, keys);
      }
    }
  }
}
if (!profiles.size) {
  throw new Error("Supply verified label-facts JSON files with Bandcamp profile links");
}
const response = await fetch("https://music.guidefari.com/api/listening/labels?view=directory", {
  signal: AbortSignal.timeout(20_000),
});
if (!response.ok) {
  await response.body?.cancel();
  throw new Error(`Label directory unavailable (${response.status})`);
}
const directory = Schema.decodeUnknownSync(LabelDirectory)(await response.json());
const plays = new Map(directory.labels.map((label) => [label.key, label.plays ?? 0]));
const output = values.output;
const file = Bun.file(output);
const images: Record<string, LabelImage> = (await file.exists())
  ? { ...Schema.decodeUnknownSync(LabelImages)(await file.json()) }
  : {};
const bySource = new Map(Object.values(images).map((image) => [image.source, image]));
for (const [source, keys] of profiles) {
  const image = bySource.get(source);
  if (image) {
    for (const key of keys) {
      images[key] = image;
    }
  }
}
const progressPath = `${output}.progress.json`;
const Progress = Schema.Struct({
  checked: Schema.Array(Schema.String),
  retryAt: Schema.Int,
});
const progressFile = Bun.file(progressPath);
const progress = (await progressFile.exists())
  ? Schema.decodeUnknownSync(Progress)(await progressFile.json())
  : { checked: [], retryAt: 0 };
if (progress.retryAt > Date.now()) {
  throw new Error(`Provider cooldown lasts until ${new Date(progress.retryAt).toISOString()}`);
}
const checked = new Set(progress.checked);
const score = (keys: Set<string>) => Math.max(...[...keys].map((key) => plays.get(key) ?? 0));
const queue = [...profiles]
  .filter(([source, keys]) => !checked.has(source) && [...keys].some((key) => !images[key]))
  .sort((a, b) => score(b[1]) - score(a[1]))
  .slice(0, limit);
await mkdir(dirname(output), { recursive: true, mode: 0o700 });
async function save(retryAt = 0) {
  await writeFile(`${output}.next`, JSON.stringify(images), { mode: 0o600 });
  await rename(`${output}.next`, output);
  await writeFile(`${progressPath}.next`, JSON.stringify({ checked: [...checked], retryAt }), {
    mode: 0o600,
  });
  await rename(`${progressPath}.next`, progressPath);
}
await save();
const window = new Window({
  settings: {
    disableJavaScriptEvaluation: true,
    disableJavaScriptFileLoading: true,
    disableCSSFileLoading: true,
  },
});
const parser = new window.DOMParser();
try {
  for (const [source, keys] of queue) {
    const page = await fetch(`${source}music`, {
      headers: { "User-Agent": "GuidefariListeningRoom/0.3 (https://music.guidefari.com)" },
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
    if (!page.ok) {
      const after = page.headers.get("Retry-After");
      const seconds = after === null ? Number.NaN : Number(after);
      const deadline = Number.isFinite(seconds)
        ? Date.now() + seconds * 1000
        : Date.parse(after ?? "");
      await page.body?.cancel();
      await save(Math.max(Date.now() + 900_000, deadline || 0));
      throw new Error(`Bandcamp unavailable (${page.status}); saved progress, no immediate retry`);
    }
    if (!page.headers.get("Content-Type")?.includes("text/html")) {
      await page.body?.cancel();
      throw new Error("Expected a Bandcamp profile page");
    }
    const html = await page.text();
    if (html.length > 5_000_000) {
      throw new Error("Bandcamp profile page exceeds size limit");
    }
    const document = parser.parseFromString(html, "text/html");
    if (!document.querySelector("#band-name-location")) {
      throw new Error("Profile metadata missing; stopped rather than recording a challenge page");
    }
    const photo = document.querySelector("img.band-photo");
    const src = photo?.getAttribute("src");
    if (src) {
      const full = photo?.closest("a")?.getAttribute("href");
      const image = Schema.decodeUnknownOption(LabelImage)({ url: full ?? src, source });
      if (image._tag === "None") {
        throw new Error("Unexpected Bandcamp profile image URL");
      }
      for (const key of keys) {
        images[key] = image.value;
      }
    }
    checked.add(source);
    await save();
    console.log(
      JSON.stringify({
        source,
        labels: [...keys],
        found: !!src,
        total: Object.keys(images).length,
      }),
    );
    await Bun.sleep(1500);
  }
} finally {
  await window.happyDOM.close();
}
