import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { print } from "./measure.mjs";

const folder = fileURLToPath(new URL(".", import.meta.url));
const examples = readdirSync(folder)
  .filter((name) => /^\d\d-.*\.mjs$/.test(name))
  .sort();
for (const [command, flags] of [
  ["node", ["--expose-gc"]],
  ["bun", []],
]) {
  const version = spawnSync(command, ["--version"], { encoding: "utf8" });
  if (version.error) {
    print(`\n${command} is not installed, skipping`);
    continue;
  }
  print(`\n${command} ${version.stdout.trim()}`);
  for (const name of examples) {
    print(name);
    const { status } = spawnSync(command, flags.concat(`${folder}${name}`), { stdio: "inherit" });
    if (status) {
      process.exitCode = 1;
    }
  }
}
