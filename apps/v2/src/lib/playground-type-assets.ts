import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { Schema } from "effect";
import type { TypeAssets } from "../components/playground/type-assets";

const require = createRequire(import.meta.url);
const root = dirname(require.resolve("effect/package.json"));
const Manifest = Schema.Struct({ version: Schema.String });
const manifest = Schema.decodeUnknownSync(Schema.fromJsonString(Manifest))(
  await readFile(join(root, "package.json"), "utf8"),
);

export const effectTypesVersion = manifest.version;

export async function effectTypeAssets(): Promise<TypeAssets> {
  const entries = await readdir(join(root, "dist"), { recursive: true });
  const definitions = await Promise.all(
    entries
      .filter((path) => path.endsWith(".d.ts"))
      .map(async (path): Promise<[string, string]> => {
        const file = join(root, "dist", path);
        return [relative(root, file), await readFile(file, "utf8")];
      }),
  );
  return {
    version: effectTypesVersion,
    files: {
      ...Object.fromEntries(definitions),
      "index.d.ts": 'export * from "./dist/index";',
    },
  };
}
