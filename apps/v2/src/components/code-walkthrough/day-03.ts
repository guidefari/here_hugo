import typescriptSource from "../concurrency-demo/typescript.ts?raw";
import effectSource from "../concurrency-demo/effect.ts?raw";
import effectCancellationSource from "../concurrency-demo/effect-cancellation.ts?raw";
import effectProductSource from "../concurrency-demo/effect-product.ts?raw";
import contractsSource from "../concurrency-demo/contracts.ts?raw";
import type { SourceFrame, SourceLine } from "./compile";
import type { PoolRun } from "./pool-state";
import { day03ShapeFrames, day03ShapeHoverSymbols, day03ShapeSharedFiles } from "./day-03-shapes";

const sourceLines = (prefix: string, source: string): ReadonlyArray<SourceLine> =>
  source
    .replaceAll('"./contracts"', '"../shared/contracts"')
    .replaceAll('"./effect-product"', '"../shared/effect-product"')
    .replaceAll('"./effect"', '"../shared/effect"')
    .trimEnd()
    .split("\n")
    .map((text, index) => ({ id: `${prefix}-${index}`, text }));
const plain = sourceLines("pool-ts", typescriptSource);
const effect = sourceLines("pool-effect", effectSource);
const effectCancellation = sourceLines("pool-effect-cancel", effectCancellationSource);
const line = (lines: ReadonlyArray<SourceLine>, text: string) =>
  lines.find((entry) => entry.text.includes(text))?.id ?? text;
const find = (lines: ReadonlyArray<SourceLine>, ...texts: ReadonlyArray<string>) =>
  lines.flatMap((entry) => (texts.some((text) => entry.text.includes(text)) ? [entry.id] : []));
const ref = (
  lines: ReadonlyArray<SourceLine>,
  text: string,
  at: string,
  symbol: string,
  note: string,
  highlight?: ReadonlyArray<string>,
) => {
  const reference = { text, line: line(lines, at), symbol, note };
  return highlight === undefined ? reference : { ...reference, lines: highlight };
};

function pool(
  implementation: "typescript" | "effect",
  lines: ReadonlyArray<SourceLine>,
  options: { readonly cancel?: boolean; readonly fail?: boolean } = {},
): PoolRun {
  const call = lines === effectCancellation ? "Effect.raceFirst" : "Effect.forEach";
  const finish = find(lines, "await Promise.all", "if (rejected)", call);
  const focus = {
    admit: find(lines, "remaining.next()", "concurrency:", "length: Math.min", call),
    fetch: find(lines, "await importOne", "importOne,", call),
    save: find(lines, "await importOne", "importOne,", call),
    completed: finish,
    cancelled: find(lines, "failure.abort", "if (rejected)", "Effect.interrupt", call),
    failed: find(lines, "failure.abort", "if (rejected)", call),
  };
  const base: PoolRun = { implementation, concurrency: 3, focus };
  if (options.cancel) {
    return { ...base, cancelAt: 4000 };
  }
  return options.fail ? { ...base, fail: { id: 5, afterMs: 1000 } } : base;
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
  ["effect-product.ts", effectProductSource],
  ["effect.ts", effectSource],
  ...day03ShapeSharedFiles,
]);
export const day03HoverSymbols = [
  "forEach",
  "raceFirst",
  "interrupt",
  "AbortController",
  "signal",
  "remaining",
  "worker",
  "importOne",
  "concurrency",
  "allSettled",
  "next",
  ...day03ShapeHoverSymbols,
];

const frames: ReadonlyArray<SourceFrame> = [
  {
    section: "Three at a time",
    ...text(
      "Today's subject: bounded concurrency",
      "Taking it full circle to a concept I learnt from BK.",
      "I want to choose how many imports run at once. How much code do I have to write and maintain to make that happen?",
    ),
    links: [
      { text: "Taking it full circle", href: "https://guidefari.com/bounded-concurrency-first/" },
      {
        text: "a concept I learnt from BK",
        href: "https://digitalgarden.bhekani.com/bounded-concurrency-first/",
      },
    ],
  },
  {
    section: "Three at a time",
    ...text(
      "Scenario: import three products at a time",
      "A user imports 5,000 products. Fetching them one at a time is slow; starting all 5,000 at once could overwhelm the supplier.",
      "Let's run three imports at a time. Each fetches a product, then saves it. The demos use eight products so we can follow the run.",
    ),
  },
  {
    section: "Three at a time",
    snapshot: "day-03/04-worker-pool",
    technology: "typescript",
    ...code(
      "Write the worker pool",
      "plain/typescript.ts",
      plain,
      "Start three async functions. Each takes the next product, fetches it and saves it, then takes another.",
      "We own this helper's concurrency option, worker loop and tracking of which products are left. Try a different limit below.",
      find(plain, "remaining", "worker()", "await importOne", "length: Math.min"),
    ),
    references: [
      ref(
        plain,
        "three async functions",
        "() => worker()",
        "worker",
        "One worker per allowed import.",
      ),
      ref(
        plain,
        "takes the next product",
        "remaining.next()",
        "next",
        "Each call hands out a different product id.",
      ),
      ref(
        plain,
        "fetches it and saves it",
        "await importOne",
        "importOne",
        "Finish the whole product before taking another.",
      ),
      ref(
        plain,
        "concurrency option",
        "length: Math.min",
        "concurrency",
        "This option is part of the helper we wrote.",
      ),
    ],
    pool: pool("typescript", plain),
  },
  {
    section: "Three at a time",
    snapshot: "day-03/10-effect-foreach",
    technology: "effect",
    ...code(
      "Use the concurrency option",
      "effect/import-products.ts",
      effect,
      "`Effect.forEach` already accepts a concurrency option. Give it the product ids and the Effect that imports one product.",
      "The loop and choice of next product belong to Effect. Our code supplies the limit and the import. Try the same limit as on the TypeScript step.",
      find(effect, "Effect.forEach", "concurrency:", "discard:"),
    ),
    references: [
      ref(
        effect,
        "concurrency option",
        "concurrency:",
        "concurrency",
        "A library option, rather than a worker-pool implementation we have to maintain.",
      ),
      ref(
        effect,
        "imports one product",
        "Effect.forEach",
        "importOne",
        "An Effect that fetches a product and then saves it.",
      ),
    ],
    links: [
      { text: "Effect.forEach", href: "https://effect.website/docs/v4/api/effect/Effect/#forEach" },
    ],
    pool: pool("effect", effect),
  },
  {
    section: "User cancels",
    ...text(
      "Scenario: the user cancels the import",
      "The user starts a big import, then cancels it. Abort the requests already running and do not start waiting products.",
      "Keep products already saved. Wait for the running imports to clean up before reporting cancellation.",
    ),
  },
  {
    section: "User cancels",
    snapshot: "day-03/07-pool-cancel",
    technology: "typescript",
    ...code(
      "Connect cancellation to every worker",
      "plain/typescript.ts",
      plain,
      "The caller's signal must reach all workers. Each checks it before taking another product and passes it into fetching and saving.",
      "Inside the product import, `fetch(url, { signal })` aborts the active request. `Promise.allSettled` waits for every worker to finish cleanup. We own that wiring.",
      find(plain, "AbortSignal.any", "throwIfAborted", "await importOne", "allSettled"),
    ),
    references: [
      ref(
        plain,
        "caller's signal",
        "const signal",
        "signal",
        "The pool combines user cancellation with its own failure signal.",
      ),
      ref(
        plain,
        "checks it before taking another product",
        "throwIfAborted",
        "signal",
        "Do not start the next product after cancellation.",
      ),
      ref(
        plain,
        "passes it into fetching and saving",
        "await importOne",
        "signal",
        "Every cancellable operation needs this signal.",
      ),
    ],
    links: [
      {
        text: "Promise.allSettled",
        href: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled",
      },
      {
        text: "fetch(url, { signal })",
        href: "https://github.com/guidefari/effect-pilled/blob/main/packages/day-03-bounded-concurrency/src/plain/http-product.ts",
      },
    ],
    pool: pool("typescript", plain, { cancel: true }),
  },
  {
    section: "User cancels",
    snapshot: "day-03/11-effect-cancel",
    technology: "effect",
    ...code(
      "Cancel the whole import",
      "effect/cancel.ts",
      effectCancellation,
      "`Effect.raceFirst` runs the import alongside the user's cancellation. When the user cancels, `Effect.interrupt` stops the import.",
      "Effect's HTTP client aborts the active requests when interrupted. The product import stays unchanged: no signal threading, no worker tracking. Effect waits for cleanup.",
      find(effectCancellation, "Effect.raceFirst", "Effect.interrupt"),
    ),
    references: [
      ref(
        effectCancellation,
        "user's cancellation",
        "onCancel.pipe",
        "onCancel",
        "An Effect that completes when the user presses Cancel.",
      ),
      ref(
        effectCancellation,
        "runs the import",
        "importProducts(ids",
        "importProducts",
        "This is the same bounded import from the previous scenario.",
      ),
    ],
    links: [
      {
        text: "Effect.raceFirst",
        href: "https://effect.website/docs/v4/api/effect/Effect/#raceFirst",
      },
      {
        text: "Effect.interrupt",
        href: "https://effect.website/docs/v4/api/effect/Effect/#interrupt",
      },
      {
        text: "Effect's HTTP client",
        href: "https://github.com/guidefari/effect-pilled/blob/main/packages/day-03-bounded-concurrency/src/effect/http-product.ts",
      },
    ],
    pool: pool("effect", effectCancellation, { cancel: true }),
  },
  {
    section: "One product fails",
    ...text(
      "Scenario: one product fails",
      "Product 5 fails while other products are still loading. For this import, we want to stop the batch.",
      "Keep the finished products. Stop the other imports, then report the error.",
    ),
  },
  {
    section: "One product fails",
    snapshot: "day-03/08-pool-failure",
    technology: "typescript",
    ...code(
      "Coordinate failure across the workers",
      "plain/typescript.ts",
      plain,
      "Catch the error, abort the other workers, wait for all of them to stop, then report the error.",
      "Our helper now owns success, cancellation and failure coordination, as well as the concurrency setting.",
      find(plain, "failure.abort", "allSettled", "if (rejected)", "throw signal.reason"),
    ),
    references: [
      ref(
        plain,
        "abort the other workers",
        "failure.abort",
        "failure",
        "A worker's error stops its siblings through the shared signal.",
      ),
      ref(
        plain,
        "wait for all of them to stop",
        "Promise.allSettled",
        "allSettled",
        "Wait before reporting the original error.",
      ),
      ref(
        plain,
        "report the error",
        "throw signal.reason",
        "signal",
        "Keep the reason that stopped the batch.",
      ),
    ],
    pool: pool("typescript", plain, { fail: true }),
  },
  {
    section: "One product fails",
    snapshot: "day-03/12-effect-failure",
    technology: "effect",
    ...code(
      "Keep the same forEach call",
      "effect/import-products.ts",
      effect,
      "The same `Effect.forEach` call already stops the other imports if one fails.",
      "No additional catch block or shared AbortController. The demo runs the same failure as TypeScript and waits for cleanup.",
      find(effect, "Effect.forEach"),
    ),
    links: [
      { text: "Effect.forEach", href: "https://effect.website/docs/v4/api/effect/Effect/#forEach" },
    ],
    pool: pool("effect", effect, { fail: true }),
  },
  ...day03ShapeFrames,
  {
    section: "What Effect buys us",
    ...text(
      "Choose a limit. Don't maintain a pool.",
      "I still choose how many imports run at once. With Effect, I don't have to build and maintain the machinery that enforces that choice.",
      "A TypeScript library can provide a pool too. What I like here is using the same Effect APIs for concurrency, cancellation and errors, instead of stitching those pieces together myself.",
    ),
    docs: [
      {
        label: "Run the Day 3 examples",
        href: "https://github.com/guidefari/effect-pilled/tree/main/packages/day-03-bounded-concurrency",
        icon: "/walkthrough/github.svg",
        description: "TypeScript worker pool, Effect, and a local HTTP demo",
      },
      {
        label: "Bounded concurrency first",
        href: "https://digitalgarden.bhekani.com/bounded-concurrency-first/",
        description: "BK's note that prompted this comparison",
      },
      {
        label: "Effect.forEach",
        href: "https://effect.website/docs/v4/api/effect/Effect/#forEach",
        icon: "/walkthrough/effect.svg",
        description: "The built-in concurrency option",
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
  { text: "Promise.allSettled", symbol: "allSettled" },
  { text: "Effect.forEach", symbol: "forEach" },
  { text: "Effect.raceFirst", symbol: "raceFirst" },
  { text: "Effect.interrupt", symbol: "interrupt" },
];

export const day03Frames: ReadonlyArray<SourceFrame> = frames.map((frame) => {
  const prose = `${frame.explanation}\n${frame.implication}`;
  const references = proseSymbols.flatMap(({ text, symbol }) => {
    if (!prose.includes(`\`${text}\``)) {
      return [];
    }
    if (frame.links?.some((link) => link.text === text)) {
      return [];
    }
    const word = new RegExp(`\\b${symbol}\\b`);
    const target = frame.lines.find((entry) => word.test(entry.text));
    return target ? [{ text, symbol, line: target.id }] : [];
  });
  return { ...frame, references: [...(frame.references ?? []), ...references] };
});
