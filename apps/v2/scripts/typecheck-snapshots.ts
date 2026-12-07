import { Glob, spawn } from "bun";

const root = new URL("../src/components/code-walkthrough/snapshots/", import.meta.url).pathname;
const configs = [...new Glob("day-*/*/tsconfig.json").scanSync(root)].sort();
const results = await Promise.all(
  configs.map(async (config) => {
    const child = spawn(["bunx", "tsc", "-p", `${root}${config}`], {
      stdout: "pipe",
      stderr: "pipe",
    });
    const [output, exit] = await Promise.all([new Response(child.stdout).text(), child.exited]);
    return { config, output, exit };
  }),
);
const failed = results.filter(({ exit }) => exit !== 0);
for (const { config, output } of failed) {
  console.error(`✗ ${config}\n${output}`);
}
console.log(`${results.length - failed.length}/${results.length} snapshots type-check`);
process.exit(failed.length === 0 ? 0 : 1);
