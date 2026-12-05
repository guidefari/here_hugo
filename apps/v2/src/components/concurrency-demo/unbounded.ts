import type { ImportOptions, ImportProduct } from "./contracts";

export async function importProducts(
  ids: ReadonlyArray<number>,
  importOne: ImportProduct,
  options: ImportOptions,
): Promise<void> {
  await Promise.all(ids.map((id) => importOne(id, { signal: options.signal })));
}
