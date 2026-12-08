import typescriptSource from "./snapshots/day-03/04-worker-pool/import-products.ts?raw";
import unwiredSource from "./snapshots/day-03/07-pool-unwired/import-products.ts?raw";
import uncoordinatedSource from "./snapshots/day-03/08-pool-uncoordinated/import-products.ts?raw";
import effectSource from "./snapshots/day-03/10-effect-foreach/src/products/import-products.ts?raw";
import effectProductSource from "../concurrency-demo/effect-product.ts?raw";
import contractsSource from "../concurrency-demo/contracts.ts?raw";
import type { SourceFrame, SourceLine } from "./compile";
import type { PoolRun } from "./pool-state";
import { day03ShapeFrames, day03ShapeHoverSymbols } from "./day-03-shapes";

const sourceLines = (prefix: string, source: string): ReadonlyArray<SourceLine> =>
  source
    .replaceAll('"./contracts"', '"../shared/contracts"')
    .replaceAll('"./effect-product"', '"../shared/effect-product"')
    .replaceAll('"./effect"', '"../shared/effect"')
    .trimEnd()
    .split("\n")
    .map((text, index) => ({ id: `${prefix}-${index}`, text }));
const plain = sourceLines("pool-ts", typescriptSource);
const unwired = sourceLines("pool-ts-unwired", unwiredSource);
const uncoordinated = sourceLines("pool-ts-uncoordinated", uncoordinatedSource);
const effect = sourceLines("pool-effect", effectSource);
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
  implementation: "typescript" | "unwired" | "uncoordinated" | "effect",
  lines: ReadonlyArray<SourceLine>,
  options: { readonly cancel?: boolean; readonly fail?: boolean } = {},
): PoolRun {
  const call = "Effect.forEach";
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
  ["product.ts", effectProductSource],
]);
export const day03HoverSymbols = [
  "forEach",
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
      "I want three imports running at once. How much code do I have to write and maintain to keep that limit?",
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
      "Each import fetches a product, then saves it. We'll run three at a time. The demo uses eight products so we can follow them.",
    ),
  },
  {
    section: "Three at a time",
    snapshot: "day-03/04-worker-pool",
    technology: "typescript",
    ...code(
      "Write the worker pool",
      "import-products.ts",
      plain,
      "Start three async functions. Each takes the next product, fetches it and saves it, then takes another.",
      "We wrote the worker loop, the limit and the check for which product comes next. We have to maintain them too. The `signal` and `failure` lines handle cancellation and failure; the next two sections show why each one matters. Try a different limit below.",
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
        "the limit",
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
      "src/products/import-products.ts",
      effect,
      "`Effect.forEach` imports the products with `concurrency: 3`. Each import holds its place until fetching and saving both finish.",
      "Effect starts the next product when one finishes. We supply the import and the limit, not the worker loop. Try the same limit as on the TypeScript step.",
      find(effect, "Effect.forEach", "concurrency:", "discard:"),
    ),
    references: [
      ref(
        effect,
        "concurrency: 3",
        "concurrency:",
        "concurrency",
        "Effect enforces this limit; we don't write the worker loop.",
      ),
      ref(
        effect,
        "Each import",
        "Effect.forEach",
        "importProduct",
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
    snapshot: "day-03/07-pool-unwired",
    technology: "typescript",
    ...code(
      "Check the signal only between products",
      "import-products.ts",
      unwired,
      "A first try: each worker checks the user's signal before it takes another product. `importOne` only gets the product id, so the signal never reaches a running fetch or save.",
      "Press Play, then ■ while products load. Nothing new starts, but the running imports keep going and save anyway. Now switch to the Step 3 pool tab and try again. It passes the signal into every import, down to `fetch(url, { signal })`, and `Promise.allSettled` waits for their cleanup. It works, but we own every link in that chain.",
      find(unwired, "throwIfAborted", "await importOne"),
    ),
    references: [
      ref(
        unwired,
        "checks the user's signal",
        "throwIfAborted",
        "signal",
        "This only stops new products from starting.",
      ),
      ref(
        unwired,
        "only gets the product id",
        "await importOne",
        "importOne",
        "No signal here, so a running fetch or save can't be stopped.",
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
    pool: pool("unwired", unwired, { cancel: true }),
    variant: {
      primaryLabel: "First try",
      label: "Step 3 pool",
      filename: "import-products.ts",
      snapshot: "day-03/04-worker-pool",
      lines: plain,
      focus: find(plain, "AbortSignal.any", "throwIfAborted", "await importOne", "allSettled"),
      pool: pool("typescript", plain, { cancel: true }),
    },
  },
  {
    section: "User cancels",
    snapshot: "day-03/11-effect-cancel",
    technology: "effect",
    ...code(
      "Cancel the whole import",
      "src/products/import-products.ts",
      effect,
      "Press ■ at the same moment as the first try. It interrupts the fiber running this `Effect.forEach`, which stops the running imports and waits for their cleanup.",
      "Nothing saves after the cancel. We don't pass a signal through each function or track workers ourselves: the code is the same as step 4. In the full example, Effect's HTTP client aborts their requests the same way.",
      find(effect, "Effect.forEach"),
    ),
    references: [
      ref(
        effect,
        "running imports",
        "Effect.forEach",
        "importProduct",
        "Cancelling forEach stops each product import it started.",
      ),
    ],
    links: [
      {
        text: "interrupts the fiber",
        href: "https://effect.website/docs/v4/api/effect/Fiber/#interrupt",
      },
      {
        text: "Effect.forEach",
        href: "https://effect.website/docs/v4/api/effect/Effect/#forEach",
      },
      {
        text: "Effect's HTTP client",
        href: "https://github.com/guidefari/effect-pilled/blob/main/packages/day-03-bounded-concurrency/src/effect/http-product.ts",
      },
    ],
    pool: pool("effect", effect, { cancel: true }),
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
    snapshot: "day-03/08-pool-uncoordinated",
    technology: "typescript",
    ...code(
      "Let each worker fail on its own",
      "import-products.ts",
      uncoordinated,
      "A first try: the workers share the user's signal, but nothing connects them to each other. When product 5 fails, its worker stops and the other two keep taking products.",
      "Press Play. The pool drops to two workers, imports the rest of the batch, and reports the error only once everything else is saved. Now switch to the Step 3 pool tab. Its shared `failure` controller lets the failing worker stop its siblings, and `Promise.allSettled` waits for their cleanup. More wiring we own.",
      find(uncoordinated, "await importOne", "allSettled", "throw rejected.reason"),
    ),
    references: [
      ref(
        uncoordinated,
        "share the user's signal",
        "const { signal }",
        "signal",
        "Only the user's cancellation reaches the workers. A failure doesn't.",
      ),
      ref(
        uncoordinated,
        "reports the error",
        "throw rejected.reason",
        "rejected",
        "Reached only after every other worker has run out of products.",
      ),
    ],
    pool: pool("uncoordinated", uncoordinated, { fail: true }),
    variant: {
      primaryLabel: "First try",
      label: "Step 3 pool",
      filename: "import-products.ts",
      snapshot: "day-03/04-worker-pool",
      lines: plain,
      focus: find(plain, "failure.abort", "allSettled", "if (rejected)", "throw signal.reason"),
      pool: pool("typescript", plain, { fail: true }),
    },
  },
  {
    section: "One product fails",
    snapshot: "day-03/12-effect-failure",
    technology: "effect",
    ...code(
      "Keep the same forEach call",
      "src/products/import-products.ts",
      effect,
      "The same `Effect.forEach` call already stops the other imports when one fails.",
      "Press Play and compare with the first try: products 4 and 6 stop as soon as product 5 fails, nothing new starts, and the error is reported after their cleanup. No catch block or shared AbortController.",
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
