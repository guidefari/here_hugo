# Effect pilled series: status

Where the "Day N of sales till BK is effect pilled" walkthroughs stand. Writing rules live in [walkthrough-writing.md](walkthrough-writing.md). Steps live in `apps/v2/src/components/code-walkthrough/day-*.ts`.

Last updated 2026-12-17.

## Days

| Day | Topic                    | Note                                         | State                |
| --- | ------------------------ | -------------------------------------------- | -------------------- |
| 1   | Typed errors             | `effect-pilled-day-1-typed-errors.md`        | Published            |
| 2   | Cancellation             | `effect-pilled-day-2-cancellation.md`        | Published            |
| 3   | Bounded concurrency      | `effect-pilled-day-3-bounded-concurrency.md` | Published 2026-12-07 |
| 4   | Streaming HTTP responses | `effect-pilled-day-4-streaming-http.md`      | Draft for review     |

## Day 3: bounded concurrency

Published 2026-12-07. The presentation now compares code ownership within each scenario:

1. Import three products at a time: the TypeScript worker pool, then Effect's concurrency option.
2. The user cancels: connect signals through the TypeScript workers, then cancel the parent Effect.
3. One product fails: coordinate the TypeScript workers, then choose `Effect.forEach` to stop or `Effect.validate` to continue.

The 23 steps now cover both cancellation policies, session cleanup, collecting failures versus stopping, CSV backpressure, concurrent product-page requests and a shared limit across two users.

Both versions use the same products, timings and concurrency settings. The Cancel button interrupts the running Effect fiber. The playground uses the same fiber lifecycle. Real HTTP tests also check that cancelling aborts active fetches and saves.

The player reuses Effect UI's runtime and owns each run in a child scope. See [walkthrough-runtime.md](walkthrough-runtime.md). Every presentation snippet, including legacy string-built code, is formatted before highlighting; see [walkthrough-formatting.md](walkthrough-formatting.md). Technology icons replace heading prefixes, and API mentions link directly to their documentation. Type-aware Effect rules check the runnable sources and playground snapshots; see [walkthrough-effect-lint.md](walkthrough-effect-lint.md).

The conclusion links each policy to its example and explains why fetching and saving a product can stay independent of those policies.

Player controls, keyboard navigation, pause/resume, adjustable limits and code-linked histories are retained. Earlier sequential and unbounded snapshots remain available in the playground.

## Playground and navigation (2026-12-07)

Merged and pushed. Design and snapshot contract: [effect-pilled-playground.md](effect-pilled-playground.md).

- The step bar switches between days and lists every step by section. Arrow navigation can cross day boundaries.
- Every code step in Days 1 to 3 has a "Run this" link to `/play/?snapshot=<id>`: a WebContainer playground with an editor and terminal, isolated by headers on `/play/` only.
- Snapshots are minimal, Node-runnable copies of each concept under `code-walkthrough/snapshots/<day>/` (12 for Day 1, 8 for Day 2, 11 for Day 3); `run-day-NN.test.ts` runs them all and `bun run typecheck` checks each against its own tsconfig.
- Days 1 and 2 keep `fetch` as the post shows it; each snapshot's `simulate.ts` swaps in a scripted fake server. Node strip-only mode rejects constructor parameter properties, so snapshot `errors.ts` declares `status` as a field. Day 1's plain telemetry uses a local console tracer in place of `@opentelemetry/api`.
- Open: trace viewer reading playground output.

## Day 4: streaming HTTP responses

Review at `https://hugo.localhost/effect-pilled-day-4-streaming-http/`. Keep the note in draft until reviewed.

1. Why can a chat app show part of an answer? How does it know when the answer is complete?
2. Decode bytes and use the same SSE parser in both implementations. Network chunks need not line up with characters or events.
3. Introduce the TypeScript reader once. Use working Effect examples for Marginalia’s completion check and preserving partial replies on disconnect. Keep cancellation during a stalled read in the playground.
4. Show how blah.chat reconnects to saved progress and retries a failed generation as a separate reply. Model the two behaviours in memory. Switch providers only before the first text arrives in the Marginalia example. Keep the TypeScript versions available in the playground. The draft has 16 steps.
5. Show seven Effect-only uses of Stream: search, timed batches, pagination, progress, large exports, polling and subscriptions. Link each takeaway to its example.

## Deferred ideas

- Dedicate a day to Services and Layers. Show how to make dependencies visible, compose implementations and test without mocking imports.
- Compare Promise combinators with Effect's interruption of sibling work.
- Make Effect wait for a wrapped promise to stop with `Effect.callback` and a cancel effect.

### Earlier import follow-up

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
