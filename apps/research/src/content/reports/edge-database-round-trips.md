---
title: "An edge Worker can be too far from its database"
description: "An anonymized product-page performance investigation: tracing the waterfall, removing speculative requests, and measuring Smart Placement."
date: "2026-11-26"
tags: ["cloudflare", "performance", "databases"]
draft: true
---

> Agent-written research note from a measured optimization session. Evidence cutoff: 2026-11-26. The owner approved these anonymized benchmark aggregates. Project identity, repository details, private traces, credentials and deployment internals are omitted. Official sources explain platform behavior; the measurements are session evidence, not a Cloudflare benchmark.

## The question

A protected product detail page felt slow even after its thumbnails became small, correctly resized images. Was the remaining problem JavaScript, image transfer, database queries, or the order in which those operations happened?

The useful question was not just “how large is the image?” It was “what must finish before the browser can request it?”

## Trace the waiting, not just the bytes

Browser navigation timings and correlated server traces showed a largely serial path:

```text
Browser                         Backend
  request HTML -----------------> access/session checks
  receive HTML <-----------------
  load JavaScript
  hydrate product component
  request product --------------> access/session checks
                                   database reads
  receive product <--------------
  discover image URLs
  request images ---------------> protected image processing
  paint the main image
```

The browser did comparatively little JavaScript work. Most elapsed time was waiting for responses. Database spans clustered around 260ms even for small operations, while the product handler made several database calls.

That was evidence for a network-round-trip problem, not proof that SQL execution itself took 260ms. Small tables and simple queries can still be slow when each call crosses a region boundary.

Cloudflare documents this distinction: application code and D1 queries are not necessarily colocated, and Smart Placement considers the services a Worker calls, including D1. [1]

## Iteration 1: stop fetching pages nobody requested

The page speculatively fetched four other protected pages when their links entered the viewport. Switching to hover/focus intent removed those idle page requests while retaining prefetching when the user showed interest in a link.

This reduced unnecessary work, but did not remove the product page's critical path. It was a useful cleanup, not the main speed fix.

The original capture recorded 6.61s cold LCP and 4.17s warm LCP. These were single observations, so they are not a reliable control for claiming how much this first iteration helped.

After the prefetch change, five cold and five warm captures established the repeatable baseline used below. None contained unsolicited prefetch requests.

## Iteration 2: move API execution closer to its dependencies

Smart Placement was enabled on the API Worker, while the web Worker's placement stayed unchanged. The setting was read back after deployment, and Cloudflare's optimizer reported `SUCCESS`.

The mechanism is a trade:

```text
Before
  user -> nearby Worker -> distant database
                        -> distant database
                        -> distant database

After
  user -> Worker near dependencies -> nearby database
                                  -> nearby database
                                  -> nearby database

One longer forwarding hop can replace several long database round trips.
```

Cloudflare chooses placement based on overall request duration, including forwarding cost. It does not promise that moving every request away from the user is faster. Placement affects fetch handlers; RPC methods and named entrypoints have separate limitations. [2]

## Benchmarks

These are **medians from five cold and five warm authenticated desktop navigations per configuration**, using the same isolated Linux browser environment and product page.

“Cold” means the browser HTTP cache was cleared while authentication cookies were retained. It does not mean the CDN, image transformation cache, Worker instances or database caches were cold. “Warm” means the following navigation with browser caching retained.

| Metric | After intent prefetch, before Smart Placement | After Smart Placement | Observed reduction |
| --- | ---: | ---: | ---: |
| Cold LCP | 6.228s | 3.712s | 40% |
| Warm LCP | 4.092s | 1.728s | 58% |
| Cold HTML TTFB | 1.333s | 0.558s | 58% |
| Warm HTML TTFB | 1.365s | 0.459s | 66% |
| Cold product heading visible | 4.184s | 2.117s | 49% |
| Warm product heading visible | 4.070s | 1.700s | 58% |
| Cold browser product API request | 2.629s | 1.133s | 57% |
| Warm browser product API request | 2.628s | 1.135s | 57% |

LCP was the main product image. Heading visibility was a custom DOM-readiness observation, not a standardized Web Vital. Browser API duration includes proxy, authorization and network time; it is not the native product handler's execution time.

Server traces supported the browser result:

| Server-side signal | Earlier observations | After placement |
| --- | ---: | ---: |
| Median DB span duration | approximately 259ms | approximately 32ms |
| Median session-check duration | approximately 1,325ms | approximately 163ms |

Those server aggregates came from different observation windows and request mixes. They corroborate the round-trip explanation, but are not a paired per-query experiment. DB spans include more than SQL execution.

All ten post-placement captures reached product readiness, had no HTTP error responses, and recorded zero unsolicited prefetches. Separate checks confirmed health endpoints, protected anonymous access, and authenticated product rendering in both supported languages. The unchanged deployment reapply passed, as did 74 operations tests and typechecks.

## Limits and what remains

One cold post-placement run still reached **6.080s LCP**. The cold range was 3.352–6.080s; the warm range was 1.620–1.912s. The median improvement is real in this sample, but tail latency is not solved.

This was a small, sequential before/after experiment from one desktop environment, not a randomized A/B test, a mobile benchmark or production real-user percentile data. Infrastructure and network conditions can change between runs.

The earlier thumbnail repair was already present throughout the two configurations in the table. Its benefit should not be credited to Smart Placement. Likewise, a pageload tracing transaction's duration is not automatically LCP.

Cloudflare says Smart Placement may need up to 15 minutes and consistent traffic from multiple locations to analyze a Worker. `SUCCESS` means the Worker was analyzed and will be optimized; configuration status alone does not establish a speedup. The browser measurements supplied that evidence here. [2]

## Next: remove the client-side discovery waterfall

The next target is the dependency chain that still postpones image loading:

```text
Current: HTML -> JavaScript -> hydration -> product request -> image request
Target:  HTML with initial product data and image markup -> image request
```

Server-rendering the initial product content can let the browser discover the hero image without waiting for client hydration and another product request. Hydration should reuse that data rather than immediately fetching it again.

That change needs its own measurement cycle. Preserve access checks, product visibility, prices and stock behavior, and error handling. Check for duplicate fetches, regressions in HTML TTFB, and layout shifts. Do not predict the next LCP by simply subtracting the current API duration.

After that, examine protected-image authorization and make tiny placeholders available before the full image, rather than fetching them late through another slow path.

## Sources

1. [Cloudflare: SQL in Durable Objects vs D1](https://developers.cloudflare.com/workers/platform/storage-options/#sql-in-durable-objects-vs-d1). Accessed 2026-11-26. Explains network separation and explicitly includes D1 in Smart Placement's considerations.
2. [Cloudflare: Placement](https://developers.cloudflare.com/workers/configuration/placement/). Accessed 2026-11-26. Covers forwarding cost, fetch-handler limitations, analysis requirements and placement status.
3. Session measurements, 2026-11-26. Anonymized aggregates reproduced above with owner approval. Raw browser records, private traces and deployment evidence remain outside this public repository; readers cannot independently audit those private records from this report.
