import { file, spawn } from "bun";

const args = process.argv.slice(2);
const origin = args.find((arg) => !arg.startsWith("--")) ?? "https://hugo.localhost";
const built = args.includes("--built");
const draftsVisible = !built && args.includes("--include-drafts");
const draft = "/effect-pilled-day-3-bounded-concurrency/";
const published = "/effect-pilled-day-2-cancellation/";
const listings = ["/", "/writing/", "/all/", "/note/", "/tags/effect/", "/tags/typescript/"];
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
  if (body.includes(draft) !== draftsVisible) {
    throw new Error(`${path} should ${draftsVisible ? "include" : "exclude"} the Day 3 draft`);
  }
  if (path !== "/" && !body.includes(published)) {
    throw new Error(`${path} lost the published Day 2 post`);
  }
  console.log(
    `✓ ${path} ${draftsVisible ? "includes" : "excludes"} drafts and retains published content`,
  );
}

const snapshotList = await read("/play/snapshots/index.json");
if (snapshotList.includes('"day-03/') !== draftsVisible) {
  throw new Error(
    `The playground snapshot list should ${draftsVisible ? "include" : "exclude"} Day 3`,
  );
}
if (!snapshotList.includes('"day-02/')) {
  throw new Error("The playground snapshot list lost the published Day 2 snapshots");
}
console.log(`✓ the playground list ${draftsVisible ? "includes" : "excludes"} Day 3 snapshots`);

const sibling = await read(published);
if (sibling.includes(draft) !== draftsVisible) {
  throw new Error(
    `The Day 2 series nav should ${draftsVisible ? "link" : "not link"} to the Day 3 draft`,
  );
}
console.log(`✓ the Day 2 series nav ${draftsVisible ? "links" : "does not link"} to the draft`);

const direct = await read(draft);
if (!direct.includes("Day #3") || !direct.includes("code-walkthrough-player")) {
  throw new Error("The direct Day 3 link no longer serves the walkthrough");
}
console.log("✓ the draft's direct link still serves the walkthrough");
