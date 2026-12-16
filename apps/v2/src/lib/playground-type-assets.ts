import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { Schema } from "effect";
import type { TypeAssets } from "../components/playground/type-assets";

const require = createRequire(import.meta.url);
const root = dirname(require.resolve("effect/package.json"));
const Manifest = Schema.Struct({ version: Schema.String });
const manifest = Schema.decodeUnknownSync(Schema.fromJsonString(Manifest))(
  await readFile(join(root, "package.json"), "utf8"),
);

export const effectTypesVersion = manifest.version;

async function declarations(directory: string, prefix = "") {
  const entries = await readdir(directory, { recursive: true });
  const definitions = await Promise.all(
    entries
      .filter((path) => path.endsWith(".d.ts"))
      .map(async (path): Promise<[string, string]> => {
        const file = join(directory, path);
        return [prefix + path, await readFile(file, "utf8")];
      }),
  );
  return Object.fromEntries(definitions);
}

export async function effectTypeAssets(): Promise<TypeAssets> {
  const parserRoot = dirname(require.resolve("eventsource-parser/package.json"));
  const [effect, parser] = await Promise.all([
    declarations(join(root, "dist"), "dist/"),
    declarations(join(parserRoot, "dist")),
  ]);
  return {
    version: effectTypesVersion,
    parser,
    files: {
      ...effect,
      "index.d.ts": 'export * from "./dist/index";',
    },
  };
}
