---
title: "An edge Worker can be too far from its database"
description: "An anonymized product-page performance investigation: tracing the waterfall, measuring Smart Placement, and server-rendering catalogue content."
date: "2026-11-26"
tags: ["cloudflare", "performance", "databases"]
draft: false
---

> Agent-written research note from a measured optimization session. Evidence cutoff: 2026-11-27. The owner approved anonymized benchmark reporting. Project identity, repository details, private traces, credentials and deployment internals are omitted. Official sources explain platform behavior; the measurements are session evidence, not a Cloudflare benchmark.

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

## Iteration 3: remove the client-side discovery waterfall

The next change removed the dependency chain that postponed image discovery:

```text
Before: HTML -> JavaScript -> hydration -> product request -> image request
After:  HTML with initial product data and image markup -> image request
        JavaScript -> hydration reuses that initial data
```

Initial catalogue content now renders on the server for the homepage, both listing pages and product detail, in both languages. Request-scoped typed API clients preserve access checks. Hydration reuses the initial query data, native image markup supports discovery before JavaScript, and the hero image receives priority.

Five further cold/warm pairs used the same product and isolated desktop browser:

| Metric | Smart Placement only | Plus server-rendered catalogue | Change |
| --- | ---: | ---: | ---: |
| Cold LCP | 3.712s | 2.540s | 32% lower |
| Warm LCP | 1.728s | 0.992s | 43% lower |
| Cold HTML TTFB | 0.558s | 0.994s | 78% higher |
| Warm HTML TTFB | 0.459s | 0.882s | 92% higher |
| Cold product heading visible | 2.117s | 1.048s | 50% lower |
| Warm product heading visible | 1.700s | 0.905s | 47% lower |
| Browser product-data requests per navigation | 1 | 0 | Eliminated |

The server waits for product data before sending HTML, so HTML TTFB rose. Content and the main image still appeared earlier because the browser no longer waited for hydration and another data request. The absent browser request is not a “0ms API” measurement: the API work moved into HTML generation.

Cold LCP ranged from 2.140–3.480s and warm LCP from 0.860–1.300s. All ten captures reached product readiness, with no HTTP errors or unsolicited prefetches. Compared with the pre-placement baseline, median cold/warm LCP fell by 59%/76%. These remain small sequential samples, not real-user percentiles.

Local checks covered visible images without JavaScript across all eight routes, filtered search, pagination reset, return-to-shop context, cart persistence and mobile overflow. Warm-navigation testing caught and fixed a blur-cache hydration mismatch. The browser regression passed without hydration errors or duplicate catalogue fetches; 86 automated tests, typechecks, lint and the production build also passed.

Live checks confirmed server-rendered content and no duplicate hydration catalogue requests across all eight routes. One earlier listing response used the fallback; a follow-up and the complete repeat passed. Initial prefetch has a two-second budget, after which the page retains its client-fetch path. SSR is therefore best effort, not a guarantee for every request. Anonymous product access still redirected to sign-in and the protected catalogue API rejected anonymous access.

Further work should measure fallback frequency, layout stability and real-user tail latency before increasing the server wait budget. Protected-image authorization remains another possible source of latency.

## Iteration 4: stop fetching placeholders nobody sees

A wider page sweep found another request-budget problem. A 24-card listing made 33 image requests on desktop and 27 in a mobile-sized viewport. Twenty-four were tiny blur placeholders fetched after hydration, including placeholders for offscreen cards. In the observed listing captures, those placeholders arrived after the first full image.

The fix keeps placeholders for visible images that are still loading:

```text
Before: every mounted card -> placeholder request
After:  visible + full image pending -> placeholder request
        full image ready -> cancel any pending placeholder request
```

Browser tests proved that offscreen and already-cached images skip the request, slow visible images still get a placeholder, switching artwork works, and full-image completion cancels a pending placeholder fetch. The existing no-JavaScript, hydration, navigation and cart checks also passed.

Two paced cold/warm pairs per viewport confirmed the listing's request reduction after deployment:

| Image request events per navigation | Before | After |
| --- | ---: | ---: |
| Cold desktop | 33 | 11–12 |
| Warm desktop | 33 | 9 |
| Cold mobile-sized viewport | 27 | 4 |
| Warm mobile-sized viewport | 27 | 3 |

Warm navigations made no placeholder requests; cold navigations made two or three on desktop and one in the mobile-sized viewport. Pending placeholders could be cancelled when the full image arrived. Request events include browser-cache hits and cancellations, so these counts are not counts of completed origin fetches.

This was a request-budget win, not a demonstrated LCP improvement. Desktop cold LCP was 1.992s before and 2.000s after; mobile-sized cold LCP was 1.906s before and 2.074s after. The small sequential samples and changing HTML TTFB do not establish a paint-time benefit or equivalence. There were no HTTP errors, duplicate catalogue fetches or meaningful layout shifts in these captures. The viewport comparison used desktop hardware without CPU or network throttling, not a physical-phone test.

An earlier rapid benchmark sweep hit session rate limiting and sent one navigation to sign-in. Subsequent measurements spaced navigations apart; two complete cold/warm pairs per page and viewport had no HTTP errors. This does not prove normal browsing has an authentication defect, nor that reducing placeholder requests alone resolves burst-related sign-in redirects. Authentication rules were not changed.

## Iteration 5: collapse the access-check waterfall

The protected API proxy checked public-access settings, then called the public HTTP session endpoint, before forwarding an image request. Each image therefore added two access-check HTTP round trips and spent part of the public session endpoint's rate-limit budget.

The replacement uses one request-scoped access-context lookup:

```text
Before: web -> settings HTTP -> session HTTP -> image API
After:  web -> access context HTTP -> image API
              settings + native session verification
```

The native API already verifies sessions directly for protected account routes. Reusing that verification avoids the public session endpoint's HTTP quota without increasing its threshold or changing login/reset limits. The response contains only access settings and minimal user fields, uses `private, no-store`, and does not cache session validity between requests.

A local Cloudflare/D1 runtime test deliberately exhausted the public session-read quota. Valid sessions still passed the new access lookup, those lookups did not change the quota records, and sign-in throttling remained active. Revoked, expired and malformed sessions were rejected immediately. A settings-read failure still treated the site as private without preventing a separately valid session from being recognized.

The release also gained an explicit API-before-web dependency: declaration order alone did not guarantee apply order. The guarded release and unchanged verification reapply completed, and live checks passed across all eight localized browsing routes. Anonymous catalogue and image requests remained unauthorized, product pages redirected to sign-in, and sign-in pages stayed accessible.

Fresh measurements bracketed this deployment using the same 24-card listing and two paced cold/warm pairs per viewport:

| Metric | Before access-context lookup | After |
| --- | ---: | ---: |
| Cold desktop LCP | 2.302s | 1.418s |
| Warm desktop LCP | 1.124s | 0.812s |
| Cold mobile-sized LCP | 2.206s | 1.360s |
| Warm mobile-sized LCP | 1.158s | 0.776s |
| Cold desktop HTML TTFB | 0.984s | 0.734s |
| Cold mobile-sized HTML TTFB | 0.989s | 0.713s |
| Cold desktop LCP-image TTFB | 1.197s | 0.623s |
| Cold mobile-sized LCP-image TTFB | 1.115s | 0.608s |

The direction was consistent in this small sample: fewer proxy round trips accompanied earlier HTML and image responses. Image TTFB includes proxy, authorization, image handling and network time; it is not native handler or database execution time. Warm image responses came from the browser cache, not a zero-cost authorization service.

All sixteen pre/post captures reached listing readiness, with no HTTP errors, duplicate browser catalogue fetches or unsolicited prefetches. Layout-shift measurements stayed negligible. This is a sequential lab comparison on desktop hardware without CPU or network throttling, not a physical-phone benchmark or real-user percentile result. The earlier product-detail measurements and this listing comparison must not be combined into one percentage reduction.

## Sources

1. [Cloudflare: SQL in Durable Objects vs D1](https://developers.cloudflare.com/workers/platform/storage-options/#sql-in-durable-objects-vs-d1). Accessed 2026-11-26. Explains network separation and explicitly includes D1 in Smart Placement's considerations.
2. [Cloudflare: Placement](https://developers.cloudflare.com/workers/configuration/placement/). Accessed 2026-11-26. Covers forwarding cost, fetch-handler limitations, analysis requirements and placement status.
3. Session measurements, 2026-11-26–27. Anonymized aggregates reproduced above with owner approval. Raw browser records, private traces and deployment evidence remain outside this public repository; readers cannot independently audit those private records from this report.
