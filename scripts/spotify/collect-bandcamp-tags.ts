import { Window } from "happy-dom";
import { Schema } from "effect";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { LibraryItem, LibraryKind, LibraryService } from "../../packages/spotify-api/saved-library";
import { tagSubjectKeys } from "../../packages/spotify-api/library-tags";

const root = ".cache/library-tags";
const Source = Schema.Struct({
  key: Schema.NonEmptyString,
  names: Schema.Array(Schema.String),
  source: Schema.String.check(Schema.isPattern(/^https:\/\//)),
  basis: Schema.Literal("artist-declared"),
});
const inventory = Schema.decodeUnknownSync(
  Schema.Struct({
    items: Schema.Array(
      Schema.Struct({ ...LibraryItem.fields, kind: LibraryKind, service: LibraryService }),
    ),
  }),
)(await Bun.file(`${root}/inventory.json`).json());
const path = `${root}/bandcamp-tags.json`;
const existing = Bun.file(path);
const rows = (await existing.exists())
  ? [...Schema.decodeUnknownSync(Schema.Array(Source))(await existing.json())]
  : [];
const done = new Set(rows.map((row) => row.source));
const targets = new Map<string, (typeof inventory.items)[number]>();
for (const item of inventory.items) {
  if (
    item.service === "bandcamp" &&
    item.kind !== "artist" &&
    item.url &&
    /^https:\/\/[\w-]+\.bandcamp\.com\/(?:album|track)\//.test(item.url)
  ) {
    targets.set(item.url, item);
  }
}
const batches = Schema.decodeUnknownSync(
  Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 200 })),
)(Number(process.argv[2] ?? "1"));
const queue = [...targets.entries()].filter(([url]) => url && !done.has(url)).slice(0, batches * 5);
await mkdir(root, { recursive: true, mode: 0o700 });
const window = new Window({
  settings: {
    disableJavaScriptEvaluation: true,
    disableJavaScriptFileLoading: true,
    disableCSSFileLoading: true,
  },
});
const parser = new window.DOMParser();
let processed = 0;
try {
  for (const [url, item] of queue) {
    if (!url) {
      continue;
    }
    if (processed > 0 && processed % 5 === 0) {
      console.log(JSON.stringify({ phase: "bandcamp-cooldown", processed, milliseconds: 150_000 }));
      await Bun.sleep(150_000);
    }
    const response = await fetch(url, {
      headers: { "User-Agent": "GuidefariListeningRoom/0.3 (https://music.guidefari.com)" },
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok || !response.headers.get("Content-Type")?.includes("text/html")) {
      await response.body?.cancel();
      throw new Error(
        `Bandcamp page unavailable (${response.status}); progress preserved, no immediate retry`,
      );
    }
    const html = await response.text();
    const document = parser.parseFromString(html, "text/html");
    const names = [...document.querySelectorAll("a.tag")].flatMap((node) =>
      node.textContent.trim() ? [node.textContent.trim()] : [],
    );
    const title = document.querySelector("#name-section .trackTitle")?.textContent.trim();
    if (!title || !names.length) {
      throw new Error(
        "Expected release metadata missing; stopped rather than treating a challenge page as empty tags",
      );
    }
    rows.push({ key: url, names, source: url, basis: "artist-declared" });
    const releaseKey = tagSubjectKeys(item, item.kind).find((key) => key.startsWith("album:"));
    if (releaseKey) {
      rows.push({ key: releaseKey, names, source: url, basis: "artist-declared" });
    }
    await writeFile(`${path}.next`, JSON.stringify(rows), { mode: 0o600 });
    await rename(`${path}.next`, path);
    processed += 1;
    console.log(
      JSON.stringify({
        phase: "bandcamp",
        processed,
        remaining: queue.length - processed,
        tags: names.length,
      }),
    );
    await Bun.sleep(1500);
  }
} finally {
  await window.happyDOM.close();
}
