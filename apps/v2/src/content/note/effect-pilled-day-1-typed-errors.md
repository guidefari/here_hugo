---
title: "Day #1 of sales till BK is effect pilled"
date: 2026-12-03
description: "starting with fetch, error handling, and retries. Same policy, plain TypeScript first, then Effect."
tags: [effect, typescript]
draft: false
series: effect-pilled
series_order: 1
code_walkthrough: day-01-fetch-retry
---


## One retry policy, both versions

Say we're making an idempotent GET. A temporary outage shouldn't immediately break the experience, but retrying forever isn't useful either.

- One initial attempt, then at most **three retries**.
- Retry rejected fetches and HTTP **502, 503, 504**.
- Wait a random amount up to **250ms, 500ms, then 1s** before each retry: exponential backoff with full jitter.
- Other HTTP errors fail immediately. Parse JSON after the retry operation, so invalid JSON doesn't trigger another request.

The jitter spreads requests out instead of having every client retry together. We're leaving timeouts and caller cancellation out of this comparison.

## Plain TypeScript

`fetch` doesn't reject on a 503. We need to check the status ourselves.

```ts
class NetworkError extends Error {}

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`)
  }
}

const retryable = (error: unknown): boolean =>
  error instanceof NetworkError ||
  (error instanceof HttpError && [502, 503, 504].includes(error.status))

async function getWithRetry(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url).catch((cause: unknown) => {
        throw new NetworkError("Fetch failed", { cause })
      })
      if (!response.ok) throw new HttpError(response.status)
      return response
    } catch (error) {
      if (!retryable(error) || attempt === 3) throw error
      const delay = Math.random() * 250 * 2 ** attempt
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }
}
```

This works. We own the attempt counter, the delay calculation, the timer, and deciding when to stop.

But `if (!retryable(error) || attempt === 3) throw error` fixes the retry limit inside the helper. The delay is hard-coded too. A caller can't ask for one retry or a slower backoff.

We could add parameters and extract a reusable policy in TypeScript. We'd just be designing and maintaining that retry API ourselves.

## Effect

Same native `fetch`, same error classes, same `retryable` check. This example uses Effect 4.

```ts
import { Duration, Effect, Random, Schedule } from "effect"

const retryPolicy = Schedule.exponential("250 millis").pipe(
  Schedule.modifyDelay(({ duration }) =>
    Effect.map(Random.next, (n) => Duration.times(duration, n))
  ),
  Schedule.upTo({ times: 3 })
)

const get = Effect.fnUntraced(function* (url: string) {
  const response = yield* Effect.tryPromise({
    try: (signal) => fetch(url, { signal }),
    catch: (cause) => new NetworkError("Fetch failed", { cause })
  })
  if (!response.ok) return yield* Effect.fail(new HttpError(response.status))
  return response
})
```

`tryPromise` puts rejected fetches into the error channel. `Effect.retry` uses the policy to decide whether to run the operation again and how long to wait.

At the call site:

```ts
const response = await Effect.runPromise(
  get("/api/products").pipe(
    Effect.retry({ schedule: retryPolicy, while: retryable })
  )
)
const data: unknown = await response.json()
```

Want one immediate retry instead? Use `Effect.retry({ times: 1, while: retryable })` at this call site. The request function stays unchanged.

The point isn't that you couldn't write the loop. It's that Effect gives us a retry API we can compose with the request, rather than build into it.

[Run both versions in the examples repo](https://github.com/guidefari/effect-pilled/tree/main/packages/day-01-fetch-retry).
