import { file, spawn } from "bun";

const args = process.argv.slice(2);
const origin = args.find((arg) => !arg.startsWith("--")) ?? "https://hugo.localhost";
const built = args.includes("--built");
const draftsVisible = !built && args.includes("--include-drafts");
const draft = args.find((arg) => arg.startsWith("--draft="))?.slice("--draft=".length);
const series = [
  "/effect-pilled-day-1-typed-errors/",
  "/effect-pilled-day-2-cancellation/",
  "/effect-pilled-day-3-bounded-concurrency/",
].filter((permalink) => permalink !== draft);
const listings = ["/writing/", "/all/", "/note/", "/tags/effect/", "/tags/typescript/"];
const feeds = [
  "/index.xml",
  "/note/index.xml",
  "/tags/effect/index.xml",
  "/tags/typescript/index.xml",
];

async function read(path: string): Promise<string> {
  if (built) {
    const filename = path.endsWith("/") ? `${path}index.html` : path;
    return file(new URL(`../apps/v2/dist${filename}`, import.meta.url)).text();
  }
  const child = spawn(
    ["curl", "--fail", "--silent", "--show-error", "--max-time", "20", new URL(path, origin).href],
    { stdout: "pipe", stderr: "pipe" },
  );
  const [body, error, exit] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (exit !== 0) {
    throw new Error(`${path}: ${error}`);
  }
  return body;
}

for (const path of [...listings, ...feeds, "/sitemap.xml"]) {
  const body = await read(path);
  for (const permalink of series) {
    if (!body.includes(permalink)) {
      throw new Error(`${path} is missing the published ${permalink}`);
    }
  }
  if (draft !== undefined && body.includes(draft) !== draftsVisible) {
    throw new Error(`${path} should ${draftsVisible ? "include" : "exclude"} the draft ${draft}`);
  }
  console.log(`✓ ${path} lists every published day of the series`);
}

const snapshotList = await read("/play/snapshots/index.json");
for (const permalink of series) {
  const day = /day-(\d+)-/.exec(permalink)?.[1];
  if (day === undefined || !snapshotList.includes(`"day-${day.padStart(2, "0")}/`)) {
    throw new Error(`The playground snapshot list is missing ${permalink}`);
  }
}
console.log("✓ the playground lists snapshots for every published day");
const draftDay = draft && /day-(\d+)-/.exec(draft)?.[1];
if (
  draftDay !== undefined &&
  snapshotList.includes(`"day-${draftDay.padStart(2, "0")}/`) !== draftsVisible
) {
  throw new Error(
    `The playground should ${draftsVisible ? "include" : "exclude"} draft snapshots for ${draft}`,
  );
}

for (const permalink of series) {
  const page = await read(permalink);
  for (const sibling of series) {
    if (!page.includes(sibling)) {
      throw new Error(`The series nav on ${permalink} does not link ${sibling}`);
    }
  }
  if (draft !== undefined && page.includes(draft) !== draftsVisible) {
    throw new Error(`The series nav on ${permalink} should not link the draft ${draft}`);
  }
}
console.log("✓ every day's series nav links every published day");

if (draft) {
  const draftPage = await read(draft);
  if (!/<meta\s+name="robots"\s+content="noindex"\s*\/?>/.test(draftPage)) {
    throw new Error(`The draft ${draft} must be marked noindex`);
  }
  if (!draftPage.includes("code-walkthrough-player")) {
    throw new Error(`The draft ${draft} must render its walkthrough for direct review`);
  }
  for (const permalink of series) {
    if (!draftPage.includes(permalink)) {
      throw new Error(`The draft ${draft} is missing a return link to ${permalink}`);
    }
  }
  console.log("✓ the draft supports direct review, is noindex, and links back to published days");

  if (draftsVisible) {
    const directStep = await read(`${draft}?step=12`);
    if (!directStep.includes("code-walkthrough-player")) {
      throw new Error(`The draft ${draft}?step=12 must support direct development review`);
    }
    console.log("✓ a direct draft step URL renders in development");
  }
}
