import type { ImportProduct } from "./contracts.ts";

export const productIds = [1, 2, 3, 4, 5, 6, 7, 8];

export const timing = { fetchMs: 2000, saveMs: 1000, stopMs: 700 };

const started = performance.now();

export function log(message: string): void {
  const seconds = ((performance.now() - started) / 1000).toFixed(2);
  console.log(`[${seconds}s] ${message}`);
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => {
      clearTimeout(handle);
      reject(signal.reason);
    };
    const handle = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });

export class ProductImportError extends Error {
  readonly productId: number;
  constructor(id: number) {
    super(`Product ${id} could not be fetched`);
    this.productId = id;
  }
}

export function fakeSupplier(options: { readonly failId?: number } = {}) {
  const inProgress = new Set<number>();

  const stage =
    (name: "fetch" | "save", ms: number): ImportProduct =>
    async (id, { signal }) => {
      signal.throwIfAborted();
      if (name === "fetch") {
        inProgress.add(id);
      }
      log(
        `product ${id} ${name === "fetch" ? "fetching" : "saving"} (${inProgress.size} in progress)`,
      );
      try {
        if (name === "fetch" && id === options.failId) {
          await sleep(ms / 2, signal);
          throw new ProductImportError(id);
        }
        await sleep(ms, signal);
        if (name === "save") {
          inProgress.delete(id);
        }
        log(`product ${id} ${name === "fetch" ? "fetched" : "saved"}`);
      } catch (error) {
        inProgress.delete(id);
        if (!signal.aborted) {
          log(`product ${id} failed`);
          throw error;
        }
        log(`product ${id} stopping`);
        await wait(timing.stopMs);
        log(`product ${id} stopped`);
        throw error;
      }
    };

  return {
    fetchProduct: stage("fetch", timing.fetchMs),
    saveProduct: stage("save", timing.saveMs),
  };
}
