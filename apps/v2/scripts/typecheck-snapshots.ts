import { Glob, spawn } from "bun";

const root = new URL("../src/components/code-walkthrough/snapshots/", import.meta.url).pathname;
const configs = [...new Glob("day-*/*/tsconfig.json").scanSync(root)].sort();
const results = [];
for (const config of configs) {
  const child = spawn(["bun", "x", "--no-install", "tsrs", "-p", `${root}${config}`], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const [output, error, exit] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  results.push({ config, output: output + error, exit });
}
const failed = results.filter(({ exit }) => exit !== 0);
for (const { config, output } of failed) {
  console.error(`✗ ${config}\n${output}`);
}
console.log(`${results.length - failed.length}/${results.length} snapshots type-check`);
process.exit(failed.length === 0 ? 0 : 1);
