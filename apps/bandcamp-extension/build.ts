import { copyFile, mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import manifest from "./manifest.json";

const root = import.meta.dir;
const out = process.env.EXTENSION_OUT ?? `${root}/dist`;
const { BANDCAMP_RESOURCE = "", BANDCAMP_API = "", BANDCAMP_ISSUER = "" } = process.env;

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const bundle = (build: string) =>
  Bun.build({
    entrypoints: ["background", "player", "bridge", "popup", "setup"].map(
      (name) => `${root}/src/${name}.ts`,
    ),
    target: "browser",
    format: "iife",
    minify: true,
    define: {
      "process.env.BANDCAMP_BUILD": JSON.stringify(build),
      "process.env.BANDCAMP_RESOURCE": JSON.stringify(BANDCAMP_RESOURCE),
      "process.env.BANDCAMP_ISSUER": JSON.stringify(BANDCAMP_ISSUER),
      "process.env.BANDCAMP_API": JSON.stringify(BANDCAMP_API),
    },
  });
const files = {
  "popup.html": `${root}/popup.html`,
  "setup.html": `${root}/setup.html`,
  "extension.css": `${root}/extension.css`,
  "tokens.css": `${root}/../spotify/src/tokens.css`,
  "icon-32.png": `${root}/../spotify/public/favicon-32.png`,
  "icon-192.png": `${root}/../spotify/public/icon-192.png`,
  "archivo.woff2": fileURLToPath(
    import.meta.resolve("@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2"),
  ),
};
const hash = new Bun.CryptoHasher("sha256");
const draft = await bundle("");
for (const part of [...draft.outputs, ...Object.values(files).map((from) => Bun.file(from))]) {
  hash.update(await part.arrayBuffer());
}
hash.update(JSON.stringify(manifest));
const build = hash.digest("hex").slice(0, 16);
const { outputs } = await bundle(build);
await Promise.all(outputs.map((output) => Bun.write(`${out}/${output.path}`, output)));
await Promise.all(Object.entries(files).map(([name, from]) => copyFile(from, `${out}/${name}`)));

const hosts = BANDCAMP_RESOURCE
  ? [...manifest.host_permissions, `${new URL(BANDCAMP_RESOURCE).origin}/*`]
  : manifest.host_permissions;
await Bun.write(
  `${out}/manifest.json`,
  JSON.stringify({ ...manifest, host_permissions: hosts }, null, 2),
);
await Bun.write(`${out}/build.txt`, build);
