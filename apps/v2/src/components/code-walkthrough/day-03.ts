import typescriptSource from "./snapshots/day-03/04-worker-pool/import-products.ts?raw";
import unwiredSource from "./snapshots/day-03/07-pool-unwired/import-products.ts?raw";
import uncoordinatedSource from "./snapshots/day-03/08-pool-uncoordinated/import-products.ts?raw";
import effectSource from "./snapshots/day-03/10-effect-foreach/src/products/import-products.ts?raw";
import cleanupSource from "./snapshots/day-03/13-effect-cleanup/src/import-with-session.ts?raw";
import plainCleanupSource from "./snapshots/day-03/14-typescript-cleanup/src/import-with-session.ts?raw";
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
const cleanup = sourceLines("cleanup", cleanupSource);
const plainCleanup = sourceLines("cleanup-ts", plainCleanupSource);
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
  "acquireUseRelease",
  "openSession",
  "closeSession",
  "next",
  ...day03ShapeHoverSymbols,
];

const frames: ReadonlyArray<SourceFrame> = [
  {
    section: "Three at a time",
    ...text(
      "Today's subject: bounded concurrency",
      "Taking it full circle to a concept I learnt from BK.",
      "In plain TypeScript, we’ll write a worker pool. In Effect, we’ll use `forEach` with a concurrency limit. Then we’ll cancel both and make an import fail.",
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
      "We need to import 5,000 products. Processing them one at a time is slow, but starting all 5,000 at once leaves us with 5,000 imports competing for resources.",
      "We’ll process three at a time. Each import fetches a product, then saves it before the next begins. The demo uses eight products so we can follow them.",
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
      "We start three workers that share a list of product IDs. Each worker takes the next ID, fetches the product and saves it before taking another.",
      "The number of workers sets the concurrency limit. If the user cancels or an import fails, we stop the batch and wait for every worker to stop. Only then do we know which products we saved.",
      find(plain, "remaining", "worker()", "await importOne", "length: Math.min"),
    ),
    references: [
      ref(
        plain,
        "three workers",
        "() => worker()",
        "worker",
        "The pool starts up to the configured number of workers, or fewer if there are fewer IDs.",
        find(plain, "const workers = Array.from", "length: Math.min", "() => worker()"),
      ),
      ref(
        plain,
        "list of product IDs",
        "const remaining = ids.values()",
        "remaining",
        "All workers share this iterator over the product IDs.",
      ),
      ref(
        plain,
        "takes the next ID",
        "remaining.next()",
        "next",
        "Each call advances the shared iterator to the next ID.",
      ),
      ref(
        plain,
        "fetches the product and saves it",
        "await importOne",
        "importOne",
        "Each worker waits for the fetch and save to finish before taking another ID.",
      ),
      ref(
        plain,
        "concurrency limit",
        "length: Math.min",
        "concurrency",
        "The pool starts no more workers than this limit.",
      ),
      ref(
        plain,
        "stop the batch",
        "failure.abort(error)",
        "failure",
        "A failing worker aborts the shared signal, asking the other workers to stop.",
        find(plain, "failure.abort(error)", "throw error"),
      ),
      ref(
        plain,
        "the user cancels",
        "const signal = AbortSignal.any",
        "signal",
        "The shared signal combines the user's cancellation signal with the failure signal.",
      ),
      ref(
        plain,
        "wait for every worker to stop",
        "await Promise.allSettled",
        "allSettled",
        "Wait for every worker to settle before reporting a failure or cancellation.",
        find(
          plain,
          "await Promise.allSettled",
          "const rejected =",
          "if (rejected)",
          "throw signal.reason",
        ),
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
      "Effect starts the next product when one finishes, so we only supply the import and the limit. Try the same limit as on the TypeScript step.",
      find(effect, "Effect.forEach", "concurrency:", "discard:"),
    ),
    references: [
      ref(effect, "concurrency: 3", "concurrency:", "concurrency", "Effect enforces this limit."),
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
      "What should happen when we cancel?",
      "Four seconds in, we’ve saved products 1, 2 and 3. We’re fetching the next three when the user cancels.",
      "We want to keep the three products we saved, stop the three fetches and leave products 7 and 8 alone. Is it enough to stop taking IDs from the queue?",
    ),
  },
  {
    section: "User cancels",
    snapshot: "day-03/07-pool-unwired",
    technology: "typescript",
    ...code(
      "Cancellation only stops new imports",
      "import-products.ts",
      unwired,
      "Cancelling the import stops the workers from taking another product, but the ones already running still get saved. We haven’t passed the cancellation signal into the work itself.",
      "The next version passes the signal into each import so it can stop those too.",
      find(unwired, "throwIfAborted", "await importOne"),
    ),
    references: [
      ref(
        unwired,
        "stops the workers from taking another product",
        "throwIfAborted",
        "signal",
        "This only stops new products from starting.",
      ),
      ref(
        unwired,
        "haven’t passed the cancellation signal",
        "await importOne",
        "importOne",
        "No signal here, so a running fetch or save can't be stopped.",
      ),
    ],
    links: [
      {
        text: "work itself",
        href: "/play/?snapshot=day-03/07-pool-unwired&file=simulate.ts&from=6",
      },
    ],
    pool: pool("unwired", unwired, { cancel: true }),
  },
  {
    section: "User cancels",
    snapshot: "day-03/06-pool-cancel",
    technology: "typescript",
    ...code(
      "Cancel running imports",
      "import-products.ts",
      plain,
      "This version can stop the running imports too. The cancellation signal reaches every import, so a fetch or save can abort. The pool waits for all three workers before reporting the result.",
      "Products already saved stay saved. The interrupted products join those we never started in `remaining`.",
      find(plain, "AbortSignal.any", "throwIfAborted", "await importOne", "allSettled"),
    ),
    references: [
      ref(
        plain,
        "cancellation signal reaches every import",
        "await importOne",
        "signal",
        "Each import receives the shared signal, so cancellation reaches the running fetch or save.",
      ),
      ref(
        plain,
        "waits for all three workers",
        "await Promise.allSettled",
        "allSettled",
        "Every worker settles before the pool reports cancellation.",
      ),
    ],
    pool: pool("typescript", plain, { cancel: true }),
  },
  {
    section: "User cancels",
    snapshot: "day-03/11-effect-cancel",
    technology: "effect",
    ...code(
      "Cancel running imports",
      "src/products/import-products.ts",
      effect,
      "The caller interrupts the fiber running `Effect.forEach`. That interruption reaches all three running imports. We didn’t have to pass an `AbortSignal` through the worker pool.",
      "Nothing saves after cancellation. In the playground, open the simulated supplier to see where each fetch stops.",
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
        text: "simulated supplier",
        href: "/play/?snapshot=day-03/11-effect-cancel&file=simulation/supplier.ts&from=8",
      },
    ],
    pool: pool("effect", effect, { cancel: true }),
  },
  {
    section: "Cleanup",
    snapshot: "day-03/14-typescript-cleanup",
    technology: "typescript",
    ...code(
      "Close the session, even when cancelled",
      "src/import-with-session.ts",
      plainCleanup,
      "Suppose the supplier gives us a session for each import. When we cancel, the import still has to close the session it opened. What happens if that takes a second?",
      "The signal makes `importProduct` reject, so we enter `finally`. We pass the signal to the import but leave it out of `closeSession`. Awaiting the close means the caller hears about the cancellation a second later.",
      find(plainCleanup, "try", "finally", "await"),
    ),
    references: [
      ref(
        plainCleanup,
        "session it opened",
        "await operations.openSession",
        "openSession",
        "If opening the session fails, we never enter the try block. There’s nothing to close.",
      ),
      ref(
        plainCleanup,
        "Awaiting the close",
        "await operations.closeSession",
        "closeSession",
        "Without await, the caller could get the cancellation error while the session was still closing.",
      ),
    ],
    trace: {
      scenario: "cleanup-typescript",
      focus: {
        importing: find(plainCleanup, "importProduct"),
        "close session": find(plainCleanup, "closeSession"),
      },
    },
  },
  {
    section: "Cleanup",
    snapshot: "day-03/13-effect-cleanup",
    technology: "effect",
    ...code(
      "Close the session, even when cancelled",
      "src/import-with-session.ts",
      cleanup,
      "In TypeScript we put `closeSession` in `finally`. With `Effect.acquireUseRelease`, we tell Effect how to open the session, use it and close it.",
      "Once the session opens, Effect runs the close step whether the import succeeds, fails or gets interrupted. Watch the trace: the import stops at 1.2s, but the caller waits until 2.2s for the session to close.",
      find(
        cleanup,
        "acquireUseRelease",
        "session.openSession",
        "session.importProduct",
        "session.closeSession",
      ),
    ),
    references: [
      ref(
        cleanup,
        "close step",
        "session.closeSession",
        "closeSession",
        "Interrupting the import won’t interrupt the close operation.",
      ),
      ref(
        cleanup,
        "Effect.acquireUseRelease",
        "Effect.acquireUseRelease",
        "acquireUseRelease",
        "The import uses the session, then waits for release before the caller receives its outcome.",
      ),
    ],
    trace: {
      scenario: "cleanup",
      focus: {
        importing: find(cleanup, "session.importProduct"),
        "close session": find(cleanup, "session.closeSession"),
      },
    },
  },
  {
    section: "One product fails",
    ...text(
      "Product 5 failed. What’s left to import?",
      "If I’m importing 5,000 products, “Product 5 failed” tells me what went wrong. It doesn’t tell me which products I can safely skip on the next run.",
      "Let’s return three lists of product IDs: `saved`, `failed` and `remaining`. A product we interrupted still needs work, just like one we never started. Both go in `remaining`.",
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
      "The workers share the user's signal, but only the worker importing product 5 sees the error. The other two keep going. By the time the pool reports the error, we’ve saved seven products and none remain.",
      "Switch to “Stop other workers” and press Play. Now the workers stop when product 5 fails. Compare the two results. The same product failed, but this time four products remain.",
      find(uncoordinated, "await importOne", "allSettled", "throw rejected.reason"),
    ),
    references: [
      ref(
        uncoordinated,
        "share the user's signal",
        "const { signal }",
        "signal",
        "Only the user's cancellation reaches every worker.",
      ),
      ref(
        uncoordinated,
        "sees the error",
        "await importOne",
        "importOne",
        "When importOne rejects, this worker exits. The other workers still have a live signal.",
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
      primaryLabel: "Other workers continue",
      label: "Stop other workers",
      title: "Stop the other workers",
      explanation:
        "When product 5 fails, this pool stops the other workers by aborting their shared signal. It waits for every worker to finish before reporting the error.",
      implication:
        "We saved products 1, 2 and 3. Product 5 failed. Products 4 and 6 were interrupted, while 7 and 8 never started. Those four go in `remaining`. Compare “Other workers continue” to see how much the result changes.",
      references: [
        ref(
          plain,
          "stops the other workers",
          "failure.abort(error)",
          "failure",
          "The failing worker aborts a signal shared by every running import.",
        ),
        ref(
          plain,
          "waits for every worker to finish",
          "await Promise.allSettled",
          "allSettled",
          "The pool does not return until every worker has settled.",
        ),
      ],
      links: [],
      filename: "import-products.ts",
      snapshot: "day-03/09-pool-failure",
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
      "What happens when one import fails?",
      "src/products/import-products.ts",
      effect,
      "In the TypeScript pool, we had to tell the other workers about the failure. Here, `Effect.forEach` stops the other imports as soon as product 5 fails. We use the same concurrency limit and the same code as before.",
      "We still have to track what we saved. Choose “Run this” to see how we work out which IDs belong in `remaining`: 4 and 6 were interrupted, and 7 and 8 never started.",
      find(effect, "Effect.forEach"),
    ),
    references: [
      ref(
        effect,
        "stops the other imports",
        "Effect.forEach",
        "forEach",
        "An unhandled failure interrupts the other running imports. Products already saved stay saved.",
      ),
      ref(
        effect,
        "concurrency limit",
        "concurrency: 3",
        "concurrency",
        "Changing this number affects how many products run together, not what happens on failure.",
      ),
    ],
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
