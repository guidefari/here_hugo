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
      "How many imports should run at once?",
      "Say we have 5,000 products to import. One at a time would take hours. Start all 5,000 at once and we might overwhelm the supplier.",
      "I learnt about bounded concurrency from BK. When I first wrote about it, the question was how much work to start. Here’s another: if we cancel halfway through, how do we know what’s left to import?",
    ),
    links: [
      { text: "first wrote about it", href: "https://guidefari.com/bounded-concurrency-first/" },
      {
        text: "bounded concurrency from BK",
        href: "https://digitalgarden.bhekani.com/bounded-concurrency-first/",
      },
    ],
  },
  {
    section: "Three at a time",
    ...text(
      "When can we start product 4?",
      "Let’s try three at a time. In the demo, fetching a product takes two seconds and saving it takes one. We’ll use eight products so we can follow each one.",
      "As soon as one worker finishes saving, it can start product 4. It doesn’t have to wait for the other two.",
    ),
  },
  {
    section: "Three at a time",
    snapshot: "day-03/04-worker-pool",
    technology: "typescript",
    ...code(
      "Build a worker pool",
      "import-products.ts",
      plain,
      "Start with three workers and one list of product IDs. Each worker takes the next ID, fetches the product and saves it, then goes back for another ID. The number of workers sets the concurrency limit.",
      "If the user cancels or an import fails, we stop the batch. Why wait for every worker to stop? Because a worker could still be saving a product.",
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
        "Taking an ID moves the list forward for everyone. Two workers can’t take the same entry.",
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
        "Try a limit of one. You’ll see each save finish before the next fetch starts.",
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
      "Let Effect manage the workers",
      "src/products/import-products.ts",
      effect,
      "We give `Effect.forEach` the IDs, the import function and a concurrency limit. Each import takes one place until the save finishes.",
      "Try a limit of one, then four. The time to import all eight products drops from 24 seconds to six. What happens if we cancel halfway through?",
      find(effect, "Effect.forEach", "concurrency:", "discard:"),
    ),
    references: [
      ref(
        effect,
        "concurrency limit",
        "concurrency:",
        "concurrency",
        "This limits the number of products in progress, not the number of requests per second.",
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
      "Now the cancellation signal reaches every import. We can stop the running imports because each fetch and save checks that signal. The pool waits for all three workers before reporting the result.",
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
      "Nothing saves after cancellation in this demo. The simulated supplier uses `Effect.sleep` for each fetch and save, so both can be interrupted.",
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
      "“Product 5 failed” tells me which product to retry. It doesn’t tell me which of the other 4,999 I can skip.",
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
      "All three workers share the user's signal, but only the worker importing product 5 sees the error. The other two keep going. By the time the pool reports the error, we’ve saved all seven other products.",
      "Switch to “Stop other workers” and press Play. The same product fails, but now four products end up in `remaining`. Which four?",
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
        "We’d already saved products 1, 2 and 3. We interrupted 4 and 6, and never started 7 and 8. Those last four go in `remaining`.",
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
      "The part I’d rather not write twice",
      "Starting three imports was easy. The tricky part was making sure that once I’d told the user which products we saved, no worker could save another one.",
      "A TypeScript library could run the pool too. I like that the same `Effect.forEach` call handled both failure and cancellation. I still decide what counts as saved and which products to retry.",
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
