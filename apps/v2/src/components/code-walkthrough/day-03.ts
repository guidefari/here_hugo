import typescriptSource from "../concurrency-demo/typescript.ts?raw";
import effectSource from "../concurrency-demo/effect.ts?raw";
import unboundedSource from "../concurrency-demo/unbounded.ts?raw";
import productSource from "../concurrency-demo/product.ts?raw";
import contractsSource from "../concurrency-demo/contracts.ts?raw";
import type { SourceFrame, SourceLine } from "./compile";
import type { PoolRun } from "./pool-state";

const sourceLines = (prefix: string, source: string): ReadonlyArray<SourceLine> =>
  source
    .replaceAll('"./contracts"', '"../shared/contracts"')
    .trimEnd()
    .split("\n")
    .map((text, index) => ({ id: `${prefix}-${index}`, text }));
const plain = sourceLines("pool-ts", typescriptSource);
const effect = sourceLines("pool-effect", effectSource);
const unbounded = sourceLines("pool-unbounded", unboundedSource);
const product = sourceLines("pool-product", productSource);
const find = (lines: ReadonlyArray<SourceLine>, ...texts: ReadonlyArray<string>) =>
  lines.flatMap((line) => (texts.some((text) => line.text.includes(text)) ? [line.id] : []));

function pool(
  implementation: PoolRun["implementation"],
  lines: ReadonlyArray<SourceLine>,
  cancel = false,
): PoolRun {
  const admit = find(lines, "remaining.next()", "concurrency:", "length: Math.min", "ids.map");
  const operation = find(lines, "await importOne", "try: (signal)", "ids.map");
  const finish = find(lines, "await Promise.all", "if (rejected)", "Effect.runPromise");
  const focus = {
    admit,
    fetch: operation,
    save: operation,
    completed: finish,
    cancelled: find(lines, "failure.abort", "if (rejected)", "signal: options.signal"),
    failed: find(lines, "failure.abort", "if (rejected)", "catch: (cause)"),
  };
  if (focus.failed.length === 0) {
    focus.failed = finish;
  }
  if (lines === product) {
    focus.admit = find(product, "makeImportOne");
    focus.fetch = find(product, "await fetchProduct");
    focus.save = find(product, "await saveProduct");
    focus.completed = find(product, "await saveProduct");
    focus.cancelled = find(product, "options");
    focus.failed = find(product, "options");
  }
  const base = {
    implementation,
    concurrency: implementation === "unbounded" ? 8 : 3,
    focus,
  } satisfies PoolRun;
  return cancel ? { ...base, cancelAt: 4000 } : base;
}

const text = (title: string, explanation: string, implication: string): SourceFrame => ({
  title,
  filename: "",
  explanation,
  implication,
  lines: [],
  focus: [],
});
const code = (
  title: string,
  filename: string,
  lines: ReadonlyArray<SourceLine>,
  explanation: string,
  implication: string,
  focus: ReadonlyArray<string>,
): SourceFrame => ({ title, filename, lines, explanation, implication, focus });

export const day03SharedFiles: ReadonlyMap<string, string> = new Map([
  ["contracts.ts", contractsSource],
]);
export const day03HoverSymbols = [
  "Effect",
  "forEach",
  "tryPromise",
  "runPromise",
  "AbortController",
  "signal",
  "remaining",
  "worker",
  "importOne",
  "concurrency",
  "allSettled",
  "makeImportOne",
  "fetchProduct",
  "saveProduct",
  "next",
  "all",
  "map",
];

const frames: ReadonlyArray<SourceFrame> = [
  text(
    "Eight products. Three work slots.",
    "A user imports 5,000 products. I don't want 5,000 requests starting at once.",
    "We'll use eight products so we can follow each one. First TypeScript, then the same behaviour with Effect.",
  ),
  code(
    "Fetch a product, then save it",
    "shared/product.ts",
    product,
    "Each product needs fetching from a supplier and saving to our catalogue. One import means both operations.",
    "Fetch and save are simulated with timers: 2 seconds to fetch, 1 second to save.",
    find(product, "await fetchProduct", "await saveProduct"),
  ),
  code(
    "Start all the imports together",
    "plain/unbounded.ts",
    unbounded,
    "Calling `importOne` in `ids.map` starts every import. `Promise.all` collects the promises. It doesn't limit concurrency.",
    "Eight products means eight active imports. With 5,000 products, the same code would try to start 5,000.",
    find(unbounded, "Promise.all", "ids.map"),
  ),
  {
    ...code(
      "Scenario: user imports eight products at once",
      "plain/unbounded.ts",
      unbounded,
      "Watch the middle fill up. Every product starts fetching before any finishes.",
      "Input size decides the concurrency. Hover a product or a timeline segment to connect it to the code.",
      find(unbounded, "ids.map"),
    ),
    pool: pool("unbounded", unbounded),
  },
  {
    ...text(
      "What is a worker pool?",
      "A worker pool is a fixed number of workers taking jobs from shared input. Here, each worker is an async loop: take a product, fetch it, save it, then take another.",
      "JavaScript still executes one piece of code at a time on this thread. While one worker awaits I/O, another can run. The work overlaps; it isn't CPU parallelism.",
    ),
    points: [
      "Three workers means at most three product imports in flight.",
      "That limits simultaneous requests, connection use and temporary per-import data.",
      "A worker keeps its slot through fetch and save. Waiting products don't start requests.",
    ],
  },
  code(
    "Let three workers share the input",
    "plain/typescript.ts",
    plain,
    "Three async workers share one iterator. Each takes the next product, waits for its whole import, then takes another.",
    "These are async loops in one JavaScript process, not worker threads. A maintained concurrency library is a valid alternative to this small pool.",
    find(plain, "remaining", "worker()", "await importOne", "length: Math.min"),
  ),
  {
    ...code(
      "Scenario: user imports eight products with three workers",
      "plain/typescript.ts",
      plain,
      "Only three products can occupy work slots. When a save finishes, its worker takes the next product.",
      "Try one, two or four slots. Changing the limit disposes the old run and starts a fresh one.",
      find(plain, "remaining.next", "await importOne", "length: Math.min"),
    ),
    pool: pool("typescript", plain),
  },
  {
    ...code(
      "Keep the slot until saving finishes",
      "shared/product.ts",
      product,
      "The product stays in its slot while the label changes from fetching to save. Finishing the fetch doesn't free the slot.",
      "We're bounding whole imports, not just requests. That includes anything awaited inside `importOne`, such as a retry wait.",
      find(product, "await fetchProduct", "await saveProduct"),
    ),
    pool: pool("typescript", product),
  },
  code(
    "Stop the workers together",
    "plain/typescript.ts",
    plain,
    "If one import fails, abort the others. If the caller cancels, stop taking products. In either case, wait for every worker to settle before returning.",
    "`Promise.allSettled` observes cleanup, not partial-success handling. This version stops the batch on a permanent failure.",
    find(
      plain,
      "AbortController",
      "AbortSignal.any",
      "throwIfAborted",
      "failure.abort",
      "allSettled",
      "if (rejected)",
    ),
  ),
  text(
    "Now, the Effect way",
    "Keep the same product operation. Keep the same limit and cancellation behaviour.",
    "Effect already knows how to own concurrent child computations. We don't need to write another worker loop.",
  ),
  code(
    "Give forEach a concurrency limit",
    "effect/import-products.ts",
    effect,
    "`Effect.forEach` runs the product operation with `concurrency: options.concurrency`. A slot stays occupied until the operation completes.",
    "`tryPromise` connects interruption to the Promise API's signal, as in Day 2. `discard: true` avoids collecting unused results.",
    find(effect, "Effect.forEach", "try: (signal)", "concurrency:"),
  ),
  {
    ...code(
      "Scenario: user imports eight products with Effect",
      "effect/import-products.ts",
      effect,
      "Same eight products. Same 2-second fetch and 1-second save. Same three slots.",
      "Effect supplies the worker and sibling-cleanup coordination.",
      find(effect, "Effect.forEach", "concurrency:"),
    ),
    pool: pool("effect", effect),
  },
  {
    ...code(
      "Scenario: user cancels while the second group loads, in TypeScript",
      "plain/typescript.ts",
      plain,
      "Auto-cancel at 4 seconds, or use Cancel import sooner. At 4 seconds, the first three products are saved; the next three are fetching.",
      "Those active fetches stop. Products 7 and 8 never start. Completed saves stay saved.",
      find(plain, "throwIfAborted", "failure.abort", "allSettled"),
    ),
    pool: pool("typescript", plain, true),
  },
  {
    ...code(
      "Scenario: user cancels while the second group loads, in Effect",
      "effect/import-products.ts",
      effect,
      "Cancel at the same point. Three saved, three interrupted, two never started.",
      "Effect settles the active children before the run returns. External operations still have to support cancellation; interruption cannot undo a completed write.",
      find(effect, "try: (signal)", "signal: options.signal"),
    ),
    pool: pool("effect", effect, true),
  },
  {
    ...text(
      "TL;DR",
      "Bound the whole operation you mean to limit. In TypeScript, a worker holds its slot through fetch and save. With Effect, bounded `forEach` owns that coordination.",
      "Concurrency isn't requests per second, extra CPU cores, or crash recovery. This is page-owned work; a submitted background job has a different lifetime. We'll cover that separately.",
    ),
    docs: [
      {
        label: "Bounded concurrency first",
        href: "https://digitalgarden.bhekani.com/bounded-concurrency-first/",
        description: "BK's note that prompted this comparison",
      },
      {
        label: "Effect.forEach",
        href: "https://effect.website/docs/v4/api/effect/Effect/#forEach",
        icon: "/walkthrough/effect.svg",
        description: "Concurrency and discarding results",
      },
      {
        label: "Day 2: cancellation",
        href: "/effect-pilled-day-2-cancellation/",
        description: "Signals and interruption",
      },
    ],
  },
];

const proseSymbols = [
  { text: "importOne", symbol: "importOne" },
  { text: "Promise.all", symbol: "all" },
  { text: "Promise.allSettled", symbol: "allSettled" },
  { text: "ids.map", symbol: "map" },
  { text: "Effect.forEach", symbol: "forEach" },
  { text: "tryPromise", symbol: "tryPromise" },
];

export const day03Frames: ReadonlyArray<SourceFrame> = frames.map((frame) => {
  const prose = `${frame.explanation}\n${frame.implication}`;
  const references = proseSymbols.flatMap(({ text, symbol }) => {
    if (!prose.includes(`\`${text}\``)) {
      return [];
    }
    const line = frame.lines.find((entry) => entry.text.includes(symbol));
    return line ? [{ text, symbol, line: line.id }] : [];
  });
  return { ...frame, references };
});
