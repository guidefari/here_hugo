import { Schema } from "effect";

const Host = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_.-]+@[a-zA-Z0-9.-]+$/));
const host = Schema.decodeUnknownSync(Host)(process.env.BANDCAMP_EXTENSION_HOST);
const folder = "Applications/bandcamp-extension";
const root = new URL("..", import.meta.url).pathname;

async function run(...command: ReadonlyArray<string>) {
  const child = Bun.spawn([...command], { cwd: root, stdout: "inherit", stderr: "inherit" });
  if (await child.exited) {
    throw new Error(`${command[0]} failed`);
  }
}

await run("bun", "run", "build.ts");
const staging = `${folder}.next`;
await run("ssh", "-o", "BatchMode=yes", host, `rm -rf ${staging}; mkdir -p ${staging} ${folder}`);
await run("scp", "-qr", "dist/.", `${host}:${staging}/`);
// build.txt goes last: it is what tells the running extension that every other file has arrived.
await run(
  "ssh",
  "-o",
  "BatchMode=yes",
  host,
  `mv ${staging}/build.txt ${folder}.build && mv -f ${staging}/* ${folder}/ && mv -f ${folder}.build ${folder}/build.txt && rmdir ${staging}`,
);
console.log("Copied. The extension updates itself within five minutes, once Bandcamp is quiet.");
