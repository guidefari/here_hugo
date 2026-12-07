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
  const operation = find(lines, "await importOne", "try: (signal)", "ids.map");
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
      "Concurrency means operations overlap in time. Bounded concurrency limits how many can be in progress at once. When one finishes, another can start.",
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
      "Build a pool from workers and a shared iterator",
      "plain/typescript.ts",
      plain,
      "A worker pool is a fixed number of workers taking jobs from a shared queue. A worker finishes one job before it takes the next, so the number of workers caps how much work runs at once. Here, a worker is an async function in a loop, and the queue is an iterator over product ids.",
      "",
      [],
    ),
    references: [
      {
        text: "fixed number of workers",
        line: line(plain, "const workers"),
        symbol: "worker",
        note: "Start one worker per slot, never more than there are products. That count is the limit.",
        lines: find(plain, "const workers"),
      },
      {
        text: "async function in a loop",
        line: line(plain, "async function worker"),
        symbol: "worker",
        note: "Take the next id, await its whole import, repeat. Return when there are no ids left.",
        lines: span(plain, "async function worker", "await importOne"),
      },
      {
        text: "iterator over product ids",
        line: line(plain, "const remaining"),
        symbol: "remaining",
        note: "One iterator shared by every worker. Each next() hands out a different id, so no product is imported twice.",
        lines: find(plain, "const remaining", "remaining.next()"),
      },
    ],
    points: [
      "One thread: when a worker reaches an await, it pauses and another worker carries on. That suits I/O like requests and database writes. It won't speed up CPU-heavy work.",
      "What it limits: requests in flight, open connections, and memory held by imports in progress.",
      "What it doesn't limit: requests per second (that needs a rate limiter), or work that blocks the thread.",
      "Other kinds of pool: Web Workers and Node worker threads run CPU-heavy work on other threads. A job queue with separate worker processes keeps work going after a crash or restart. Libraries like p-limit package the same async pattern we're about to write.",
    ],
  },
  {
    snapshot: "day-03/04-worker-pool",
    section: "Plain TypeScript",
    ...code(
      "Run three workers over one iterator",
      "plain/typescript.ts",
      plain,
      "Three async workers share one iterator. Each takes the next product, waits for its whole import, then takes another.",
      "Only three products are in progress at a time. A product holds its slot through fetch and save, and only when the save finishes does that worker take the next one. Try one, two or four slots.",
      find(plain, "remaining", "worker()", "await importOne", "length: Math.min"),
    ),
    references: [
      ref(
        plain,
        "Three async workers",
        "const workers",
        "worker",
        "concurrency is 3, so this starts three workers.",
      ),
      ref(
        plain,
        "one iterator",
        "const remaining",
        "remaining",
        "Every worker pulls from this same iterator.",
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
        "waits for its whole import",
        "await importOne",
        "importOne",
        "The worker is stuck here through fetch and save. That's what holds the slot.",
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
      "`Promise.allSettled` waits until every worker has actually stopped. Promise.all would reject as soon as the first worker failed and return while the others were still stopping. The next two runs show it: the yellow ┃ marks when the import returns.",
      find(plain, "AbortSignal.any", "throwIfAborted", "failure.abort", "allSettled"),
    ),
    prose: [
      {
        id: "stop-why",
        text: "Two things should end the whole import: the user cancels, or one product fails. Either way, the other workers shouldn't keep importing products nobody will use.",
      },
      {
        id: "stop-how",
        text: "All workers watch one shared signal that fires when either happens. A worker checks it before taking the next product, and a failing worker fires it for the rest. The same signal goes into importOne, so fetches already running stop too.",
      },
    ],
    explanation:
      "Two things should end the whole import: the user cancels, or one product fails. Either way, the other workers shouldn't keep importing products nobody will use. All workers watch one shared signal that fires when either happens. A worker checks it before taking the next product, and a failing worker fires it for the rest. The same signal goes into importOne, so fetches already running stop too.",
    references: [
      ref(
        plain,
        "one shared signal",
        "const signal",
        "signal",
        "Fires if the user cancels (options.signal) or any worker fails (failure.signal).",
        find(plain, "const failure", "const signal"),
      ),
      ref(
        plain,
        "checks it before taking the next product",
        "throwIfAborted",
        "signal",
        "Once the signal fires, no worker takes another product.",
      ),
      ref(
        plain,
        "a failing worker fires it",
        "failure.abort",
        "failure",
        "The first error aborts the shared signal for every other worker.",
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
      "Same product import, same limit, same cancellation and failure behaviour.",
      "Effect already knows how to run a set of child tasks and clean them up together. We don't need to write the worker loop.",
    ),
  },
  {
    snapshot: "day-03/10-effect-foreach",
    section: "Effect",
    ...code(
      "Give forEach a concurrency limit",
      "effect/import-products.ts",
      effect,
      "`Effect.forEach` runs the product import with `concurrency: options.concurrency`. A slot stays taken until that import finishes.",
      "Same eight products, same timings, same three slots. `tryPromise` passes interruption on to the import's signal, as in Day 2, and `discard: true` skips collecting results we don't use. There's no signal option: whoever runs this Effect cancels it by interrupting it.",
      find(effect, "Effect.forEach", "try: (signal)", "concurrency:"),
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
        "until that import finishes",
        "try: (signal)",
        "importOne",
        "The slot is held while this promise runs: fetch and save.",
      ),
    ],
    pool: pool("effect", effect),
  },
  {
    snapshot: "day-03/11-effect-cancel",
    section: "Effect",
    ...code(
      "Scenario: user cancels while products 4–6 fetch, and forEach interrupts them",
      "effect/import-products.ts",
      effect,
      "Cancel at the same point: three saved, three interrupted, two never started.",
      "Watch the ┃: this time it lands before the striped tails end. Effect aborts each import's signal and returns. `tryPromise` doesn't wait for a promise to finish stopping; it trusts the promise to respect its signal.",
      find(effect, "try: (signal)"),
    ),
    references: [
      ref(
        effect,
        "aborts each import's signal",
        "try: (signal)",
        "signal",
        "On interruption, Effect aborts this signal. importOne still has to pass it on to fetch and save.",
      ),
      ref(
        effect,
        "doesn't wait for a promise to finish stopping",
        "Effect.tryPromise",
        "tryPromise",
        "tryPromise aborts the signal and moves on. It never awaits the promise again.",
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
      "The same products are saved, stopped and never started as in the TypeScript pool, without the shared AbortController, the catch block or `Promise.allSettled`. One difference: the ┃ lands before the tails end, because Effect doesn't wait for wrapped promises to stop.",
      find(effect, "Effect.forEach", "catch: (cause)"),
    ),
    references: [
      ref(
        effect,
        "Product 5 fails",
        "catch: (cause)",
        "cause",
        "The rejection becomes a failure here, and forEach fails with it.",
      ),
    ],
    pool: pool("effect", effect, { fail: true }),
  },
  {
    section: "Wrap up",
    ...text(
      "TL;DR",
      "Limit the whole operation, not just the request inside it. In TypeScript, a worker holds its slot through fetch and save. With Effect, `forEach` with `concurrency` does that bookkeeping for you.",
      "One catch: Effect waits for the work it runs, but a promise wrapped in `tryPromise` only has its signal aborted. If that work must finish stopping before you return, wait for it yourself. A concurrency limit isn't a rate limit, extra CPU cores or crash recovery. This import belongs to the page; a background job the user submits lives longer, and we'll cover that separately.",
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
