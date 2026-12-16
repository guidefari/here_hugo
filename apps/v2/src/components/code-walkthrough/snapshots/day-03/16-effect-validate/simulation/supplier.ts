import { Effect } from "effect";
import { log, timing } from "./scenario.ts";
import { ProductImportError } from "../src/products/import-product.ts";

export function fakeSupplier(options: { readonly failId?: number } = {}) {
  const inProgress = new Set<number>();
  const stage =
    (name: "fetch" | "save", duration: (id: number) => number) =>
    (id: number) =>
      Effect.gen(function* () {
        if (name === "fetch") inProgress.add(id);
        log(
          `product ${id} ${name === "fetch" ? "fetching" : "saving"} (${inProgress.size} in progress)`,
        );
        if (name === "fetch" && id === options.failId) {
          yield* Effect.sleep(1000);
          return yield* new ProductImportError({
            productId: id,
            message: `Product ${id} could not be fetched`,
          });
        }
        yield* Effect.sleep(duration(id));
        if (name === "save") inProgress.delete(id);
        log(`product ${id} ${name === "fetch" ? "fetched" : "saved"}`);
      }).pipe(
        Effect.tapError(() =>
          Effect.sync(() => {
            inProgress.delete(id);
            log(`product ${id} failed`);
          }),
        ),
        Effect.onInterrupt(() =>
          Effect.sync(() => {
            inProgress.delete(id);
            log(`product ${id} stopping`);
            log(`product ${id} stopped`);
          }),
        ),
      );
  return {
    fetchProduct: stage("fetch", timing.fetchMs),
    saveProduct: stage("save", () => timing.saveMs),
  };
}
