import typescriptSource from "../concurrency-demo/typescript.ts?raw";
import effectSource from "../concurrency-demo/effect.ts?raw";
import effectProductSource from "../concurrency-demo/effect-product.ts?raw";
import unboundedSource from "../concurrency-demo/unbounded.ts?raw";
import productSource from "../concurrency-demo/product.ts?raw";
import contractsSource from "../concurrency-demo/contracts.ts?raw";
import type { SourceFrame, SourceLine } from "./compile";
import type { PoolRun } from "./pool-state";

const sourceLines = (prefix: string, source: string): ReadonlyArray<SourceLine> =>
  source
    .replaceAll('"./contracts"', '"../shared/contracts"')
    .replaceAll('"./effect-product"', '"../shared/effect-product"')
    .trimEnd()
    .split("\n")
    .map((text, index) => ({ id: `${prefix}-${index}`, text }));
const plain = sourceLines("pool-ts", typescriptSource);
const effect = sourceLines("pool-effect", effectSource);
const unbounded = sourceLines("pool-unbounded", unboundedSource);
const product = sourceLines("pool-product", productSource);
const line = (lines: ReadonlyArray<SourceLine>, text: string) =>
  lines.find((entry) => entry.text.includes(text))?.id ?? text;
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
const span = (lines: ReadonlyArray<SourceLine>, from: string, to: string) => {
  const start = lines.findIndex((entry) => entry.text.includes(from));
  const end = lines.findIndex((entry, index) => index >= start && entry.text.includes(to));
  return lines.slice(start, end + 1).map((entry) => entry.id);
};
const find = (lines: ReadonlyArray<SourceLine>, ...texts: ReadonlyArray<string>) =>
  lines.flatMap((line) => (texts.some((text) => line.text.includes(text)) ? [line.id] : []));

interface PoolOptions {
  readonly cancel?: boolean;
  readonly fail?: boolean;
  readonly concurrency?: 1 | 3;
}

function pool(
  implementation: PoolRun["implementation"],
  lines: ReadonlyArray<SourceLine>,
  options: PoolOptions = {},
): PoolRun {
  const admit = find(lines, "remaining.next()", "concurrency:", "length: Math.min", "ids.map");
  const operation = find(lines, "await importOne", "importOne,", "ids.map");
  const finish = find(lines, "await Promise.all", "if (rejected)", "Effect.forEach(");
  const focus = {
    admit,
    fetch: operation,
    save: operation,
    completed: finish,
    cancelled: find(
      lines,
      "failure.abort",
      "if (rejected)",
      "signal: options.signal",
      "try: (signal)",
    ),
    failed: find(lines, "failure.abort", "if (rejected)", "catch: (cause)"),
  };
  if (focus.failed.length === 0) {
    focus.failed = finish;
  }
  if (focus.cancelled.length === 0) {
    focus.cancelled = finish;
  }
  if (lines === product) {
    focus.admit = find(product, "makeImportOne");
    focus.fetch = find(product, "await fetchProduct");
    focus.save = find(product, "await saveProduct");
    focus.completed = find(product, "await saveProduct");
    focus.cancelled = find(product, "options");
    focus.failed = find(product, "options");
  }
  let base: PoolRun = {
    implementation,
    concurrency: implementation === "unbounded" ? 8 : (options.concurrency ?? 3),
    focus,
  };
  if (options.concurrency === 1) {
    base = { ...base, limits: false };
  }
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
  {
    section: "The problem",
    ...text(
      "Today's subject: bounded concurrency",
      "Taking it full circle to a concept I learnt from BK.",
      "Run a few imports at a time. When one finishes, start the next. That's bounded concurrency.",
    ),
    links: [
      {
        text: "Taking it full circle",
        href: "https://guidefari.com/bounded-concurrency-first/",
      },
      {
        text: "a concept I learnt from BK",
        href: "https://digitalgarden.bhekani.com/bounded-concurrency-first/",
      },
    ],
  },
  {
    snapshot: "day-03/02-one-at-a-time",
    section: "The problem",
    ...code(
      "Import products one at a time",
      "shared/product.ts",
      product,
      "Each product is fetched from a supplier, then saved to our catalogue.",
      "Here they run one product at a time.",
      find(product, "await fetchProduct", "await saveProduct"),
    ),
    references: [
      ref(
        product,
        "fetched from a supplier",
        "await fetchProduct",
        "fetchProduct",
        "Wait for the supplier's response before doing anything else.",
      ),
      ref(
        product,
        "saved to our catalogue",
        "await saveProduct",
        "saveProduct",
        "The import only finishes once this save does.",
      ),
    ],
    pool: pool("typescript", product, { concurrency: 1 }),
  },
  {
    snapshot: "day-03/03-promise-all",
    section: "The problem",
    ...code(
      "Start every import at once with Promise.all",
      "plain/unbounded.ts",
      unbounded,
      "Calling `importOne` inside `ids.map` starts every import straight away. `Promise.all` only waits for them; it doesn't limit how many run.",
      "All eight start fetching together and finish together. With 5,000 products, this line would start 5,000 requests.",
      find(unbounded, "Promise.all", "ids.map"),
    ),
    pool: pool("unbounded", unbounded),
  },
  {
    snapshot: "day-03/04-worker-pool",
    section: "Plain TypeScript",
    ...code(
      "Process up to three products at a time",
      "plain/typescript.ts",
      plain,
      "Start three async functions. Each fetches and saves one product, then takes the next product from the list. This keeps at most three imports running at once. These functions are called workers. Together, they form a worker pool. They share one list so each product gets processed once.",
      "",
      [],
    ),
    references: [
      {
        text: "Start three async functions",
        line: line(plain, "const workers"),
        symbol: "worker",
        note: "Start one worker per slot, never more than there are products. That count is the limit.",
        lines: find(plain, "const workers"),
      },
      {
        text: "Each fetches and saves one product",
        line: line(plain, "async function worker"),
        symbol: "worker",
        note: "Take the next id, await its whole import, repeat. Return when there are no ids left.",
        lines: span(plain, "async function worker", "await importOne"),
      },
      {
        text: "They share one list",
        line: line(plain, "const remaining"),
        symbol: "remaining",
        note: "Keeps track of the next product for all three workers, so no product is imported twice.",
        lines: find(plain, "const remaining", "remaining.next()"),
      },
    ],
    points: [
      "While one request waits for a response, another can start. JavaScript still runs one piece of code at a time, so this won't make calculations run faster.",
    ],
  },
  {
    snapshot: "day-03/04-worker-pool",
    section: "Plain TypeScript",
    ...code(
      "Fetch and save up to three products at a time",
      "plain/typescript.ts",
      plain,
      "Three workers take products from the same list. Each takes the next product, fetches it and saves it, then takes another.",
      "When one product finishes saving, the next can start. Change the limit below to try one, two or four products at a time.",
      find(plain, "remaining", "worker()", "await importOne", "length: Math.min"),
    ),
    references: [
      ref(
        plain,
        "Three workers",
        "const workers",
        "worker",
        "concurrency is 3, so this starts three workers.",
      ),
      ref(
        plain,
        "same list",
        "const remaining",
        "remaining",
        "Keeps track of which product comes next for all three workers.",
      ),
      ref(
        plain,
        "takes the next product",
        "remaining.next()",
        "next",
        "Hands this worker an id no other worker has.",
      ),
      ref(
        plain,
        "fetches it and saves it",
        "await importOne",
        "importOne",
        "This worker waits until the product is fetched and saved before taking another.",
      ),
    ],
    pool: pool("typescript", plain),
  },
  {
    snapshot: "day-03/07-pool-cancel",
    section: "Plain TypeScript",
    ...code(
      "Stop every worker when one fails or the user cancels",
      "plain/typescript.ts",
      plain,
      "",
      "Use `Promise.allSettled` to wait for every worker to stop before reporting the error.",
      find(plain, "AbortSignal.any", "throwIfAborted", "failure.abort", "allSettled"),
    ),
    prose: [
      {
        id: "stop-why",
        text: "Two things should end the whole import: the user cancels, or one product fails. Either way, the other workers shouldn't keep importing products nobody will use.",
      },
      {
        id: "stop-how",
        text: "All workers use one shared signal to know when to stop. Each checks it before taking the next product. If one product fails, cancel the other imports too. Pass the same signal to importOne so fetches already running stop too.",
      },
    ],
    explanation:
      "Two things should end the whole import: the user cancels, or one product fails. Either way, the other workers shouldn't keep importing products nobody will use. All workers use one shared signal to know when to stop. Each checks it before taking the next product. If one product fails, cancel the other imports too. Pass the same signal to importOne so fetches already running stop too.",
    references: [
      ref(
        plain,
        "one shared signal",
        "const signal",
        "signal",
        "Combines user cancellation (options.signal) and worker failure (failure.signal) into one stop signal.",
        find(plain, "const failure", "const signal"),
      ),
      ref(
        plain,
        "checks it before taking the next product",
        "throwIfAborted",
        "signal",
        "Once cancelled, no worker takes another product.",
      ),
      ref(
        plain,
        "cancel the other imports too",
        "failure.abort",
        "failure",
        "The first error cancels the other workers through the shared signal.",
        span(plain, "} catch (error)", "throw error"),
      ),
      ref(
        plain,
        "fetches already running stop too",
        "await importOne",
        "signal",
        "importOne gets the shared signal, so an in-flight fetch aborts with it.",
      ),
    ],
  },
  {
    snapshot: "day-03/07-pool-cancel",
    section: "Plain TypeScript",
    ...code(
      "Scenario: user cancels while products 4–6 fetch",
      "plain/typescript.ts",
      plain,
      "The import cancels at 4 seconds, or press Cancel import sooner. At 4 seconds, products 1 to 3 are saved and 4 to 6 are fetching.",
      "Those fetches stop, and products 7 and 8 never start. Stopping takes a moment (the striped tails), and the import only returns once every worker has stopped.",
      find(plain, "throwIfAborted", "failure.abort", "allSettled"),
    ),
    references: [
      ref(
        plain,
        "Those fetches stop",
        "await importOne",
        "signal",
        "The running imports got the shared signal, so their fetches abort.",
      ),
      ref(
        plain,
        "never start",
        "throwIfAborted",
        "signal",
        "Workers check the signal before taking another product, so 7 and 8 are never taken.",
      ),
      ref(
        plain,
        "only returns once every worker has stopped",
        "Promise.allSettled",
        "allSettled",
        "allSettled waits for all three workers, including their stopping imports.",
      ),
    ],
    pool: pool("typescript", plain, { cancel: true }),
  },
  {
    snapshot: "day-03/08-pool-failure",
    section: "Plain TypeScript",
    ...code(
      "Scenario: product 5's fetch fails",
      "plain/typescript.ts",
      plain,
      "Product 5's fetch fails a second in. Its worker aborts the shared signal, so the other workers stop too.",
      "Products 4 and 6 are interrupted, and 7 and 8 never start. The import rejects once every worker has stopped, so the ┃ lands after the striped tails.",
      find(plain, "failure.abort", "allSettled", "if (rejected)"),
    ),
    references: [
      ref(
        plain,
        "aborts the shared signal",
        "failure.abort",
        "failure",
        "Product 5's error lands in this catch and aborts the signal.",
      ),
      ref(
        plain,
        "rejects once every worker has stopped",
        "throw signal.reason",
        "signal",
        "allSettled has waited for every worker, so the import rejects with product 5's error.",
        span(plain, "const results", "throw signal.reason"),
      ),
    ],
    pool: pool("typescript", plain, { fail: true }),
  },
  {
    section: "Effect",
    ...text(
      "Now, the Effect way: forEach with a limit",
      "Same product import, same limit.",
      "Effect handles starting the next product and cancelling the others if one fails. We don't need our own worker loop.",
    ),
  },
  {
    snapshot: "day-03/10-effect-foreach",
    section: "Effect",
    ...code(
      "Give forEach a concurrency limit",
      "effect/import-products.ts",
      effect,
      "`Effect.forEach` runs an Effect for each product, with `concurrency: options.concurrency`. Each product counts as in progress until fetching and saving both finish.",
      "`discard: true` skips collecting results. If one import fails or the user cancels, forEach cancels the others and waits for their cleanup.",
      find(effect, "Effect.forEach", "importOne,", "concurrency:"),
    ),
    references: [
      ref(
        effect,
        "concurrency: options.concurrency",
        "concurrency:",
        "concurrency",
        "At most this many imports run at once. forEach starts the next id when one finishes.",
      ),
      ref(
        effect,
        "until fetching and saving both finish",
        "Effect.forEach",
        "importOne",
        "importOne is an Effect that fetches and saves one product.",
      ),
    ],
    pool: pool("effect", effect),
  },
  {
    snapshot: "day-03/11-effect-cancel",
    section: "Effect",
    ...code(
      "Scenario: user cancels the Effect import",
      "effect/import-products.ts",
      effect,
      "Cancel at the same point: three saved, three interrupted, two never started.",
      "Like the TypeScript version, Effect cancels the running imports and waits for each import to stop. The ┃ lands after the striped tails end.",
      find(effect, "Effect.forEach", "importOne,"),
    ),
    references: [
      ref(
        effect,
        "cancels the running imports",
        "Effect.forEach",
        "forEach",
        "Cancelling forEach cancels each product import it started.",
      ),
      ref(
        effect,
        "waits for each import to stop",
        "Effect.forEach",
        "forEach",
        "forEach waits for the running Effects and their cleanup before returning.",
      ),
    ],
    pool: pool("effect", effect, { cancel: true }),
  },
  {
    snapshot: "day-03/12-effect-failure",
    section: "Effect",
    ...code(
      "Scenario: product 5's fetch fails, and forEach stops the rest",
      "effect/import-products.ts",
      effect,
      "Product 5 fails at the same point. `Effect.forEach` interrupts the imports still running and starts no more.",
      "Both versions wait for the other imports to stop before reporting the error. The same products are saved, stopped and never started, and the ┃ lands after the striped tails end.",
      find(effect, "Effect.forEach", "importOne,"),
    ),
    references: [
      ref(
        effect,
        "Product 5 fails",
        "Effect.forEach",
        "forEach",
        "forEach reports the failed product after cancelling the others and waiting for cleanup.",
      ),
    ],
    pool: pool("effect", effect, { fail: true }),
  },
  {
    section: "Wrap up",
    ...text(
      "TL;DR",
      "Count each product as in progress until it has been fetched and saved. Start the next product only when one finishes. In TypeScript, we wrote a worker loop. With Effect, we used `forEach` with a concurrency limit.",
      "If the user cancels or one product fails, both versions cancel the remaining imports and wait for them to stop. TypeScript uses `Promise.allSettled`. Effect's `forEach` handles cancellation and waits for cleanup.",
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
  { text: "onInterrupt", symbol: "onInterrupt" },
];

export const day03Frames: ReadonlyArray<SourceFrame> = frames.map((frame) => {
  const prose = `${frame.explanation}\n${frame.implication}`;
  const references = proseSymbols.flatMap(({ text, symbol }) => {
    if (!prose.includes(`\`${text}\``)) {
      return [];
    }
    const word = new RegExp(`\\b${symbol}\\b`);
    const line = frame.lines.find((entry) => word.test(entry.text));
    return line ? [{ text, symbol, line: line.id }] : [];
  });
  return { ...frame, references: [...(frame.references ?? []), ...references] };
});
