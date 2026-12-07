# Effect pilled series: status

Where the "Day N of sales till BK is effect pilled" walkthroughs stand. Writing rules live in [walkthrough-writing.md](walkthrough-writing.md). Steps live in `apps/v2/src/components/code-walkthrough/day-*.ts`.

Last updated 2026-12-07.

## Days

| Day | Topic | Note | State |
| --- | --- | --- | --- |
| 1 | Typed errors | `effect-pilled-day-1-typed-errors.md` | Published |
| 2 | Cancellation | `effect-pilled-day-2-cancellation.md` | Published |
| 3 | Bounded concurrency | `effect-pilled-day-3-bounded-concurrency.md` | Draft (`draft: true`, `noindex: true`), in review |
| 4 | Compose the import: retries and reporting | Not started | Outline below, undecided |

## Day 3: where it is

Done on 2026-12-05, committed locally, **not pushed** (waiting for the owner's go-ahead):

- Steps retitled by what they do; the "keep the slot" step folded into the pool step.
- Step 4 shows the worker pool code; key words on every code step link to their lines with a note.
- Step 6 rewritten: why stop together, how the shared signal does it, why `allSettled` over `Promise.all`.
- Interrupted imports take 0.7s to stop (striped tails), and a yellow marker shows when the import returns. TypeScript returns after the tails; Effect returns before them, because `tryPromise` aborts the signal and doesn't wait for the promise. Copy on the Effect steps and TL;DR corrected to say so.
- The Effect version is a plain Effect (`Effect.forEach`); the demo runtime runs and interrupts it.
- Player: runs wait for Play (space), can be paused, and the code pane stops following a run once the reader scrolls it. Applies to Day 2 and Day 3.

Open:

- The owner has uncommitted copy edits in `day-03.ts` (new intro text, shorter step 2, two worker-pool points removed). Keep or drop them, then commit.
- Owner to read the page end to end and judge whether it feels intuitive.
- Push the local commits once approved, then decide when to publish Day 3.
- Candidate citations for the TL;DR: Rob Pike's "Concurrency is not Parallelism", MDN's JavaScript execution model, p-limit, Netflix's "Performance Under Load".

## Playground and navigation (2026-12-07)

On branch `feat/effect-pilled-playground`, not pushed. Design and snapshot contract: [effect-pilled-playground.md](effect-pilled-playground.md).

- Post header switches between days in the series; the step bar lists every step by section ("Step 4 of 13").
- Every code step in Days 1 to 3 has a "Run this" link to `/play/?snapshot=<id>`: a WebContainer playground with an editor and terminal, isolated by headers on `/play/` only.
- Snapshots are minimal, Node-runnable copies of each concept under `code-walkthrough/snapshots/<day>/` (12 for Day 1, 8 for Day 2, 8 for Day 3); `run-day-NN.test.ts` runs them all and `bun run typecheck` checks each against its own tsconfig.
- Days 1 and 2 keep `fetch` as the post shows it; each snapshot's `simulate.ts` swaps in a scripted fake server. Node strip-only mode rejects constructor parameter properties, so snapshot `errors.ts` declares `status` as a field. Day 1's plain telemetry uses a local console tracer in place of `@opentelemetry/api`.
- Open: trace viewer reading playground output.

## Day 4 outline (undecided)

Concurrency usually comes with retries and reporting what saved and what failed. One concept per post, so this is its own Day, not more Day 3 steps.

1. Retry a product without losing its slot (does a backoff wait hold the slot?)
2. Report what saved and what failed (switch from fail-fast to carry on and report)
3. Count the cost of this plumbing (the TypeScript version, shown once)
4. Now, the Effect way: add a retry
5. Collect failures instead of stopping
6. Scenario: product 5 fails twice, then saves
7. Scenario: product 5 never recovers
8. TL;DR

Before building, check the exact Effect v4 names in `node_modules` (`Effect.retry`, `Schedule`, partition or result helpers).

Durability (surviving a crash or a closed tab) is a separate later Day: it needs persistence and a job runner.

## Deferred ideas

- A Day on Promise combinators versus Effect's: `all`, `allSettled`, `race` and `any` never cancel the losers; Effect's `all` and `race` interrupt them.
- Making Effect wait for a wrapped promise to stop (`Effect.callback` with a cancel effect), possibly in a "wrapping promises properly" Day.
