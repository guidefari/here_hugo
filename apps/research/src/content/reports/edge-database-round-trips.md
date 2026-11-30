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

<figure class="diagram">
<p class="diagram-title">A largely serial path</p>
<div class="d-scroll" tabindex="0" role="group" aria-label="Request waterfall between the browser and the backend, scrolls sideways on small screens">
<svg class="d-svg" style="--d-min:34rem" viewBox="0 0 680 400" role="img" aria-labelledby="edge-serial-title edge-serial-desc">
<title id="edge-serial-title">Request waterfall between the browser and the backend</title>
<desc id="edge-serial-desc">The browser requests HTML, waits, loads JavaScript and hydrates, then requests product data, waits, discovers image URLs, then requests images and waits again before painting the main image. Each backend request runs access and session checks.</desc>
<defs><marker id="edge-serial-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z"/></marker></defs>
<rect class="n" x="130" y="14" width="140" height="40" rx="10"/><rect class="n" x="410" y="14" width="140" height="40" rx="10"/>
<g text-anchor="middle"><text class="t" x="200" y="40">Browser</text><text class="t" x="480" y="40">Backend</text></g>
<path class="life" d="M200 54 V390 M480 54 V390"/>
<path class="e is-faint" d="M28 70 V384" marker-end="url(#edge-serial-arrow)"/>
<text class="t-kicker" x="18" y="230" transform="rotate(-90 18 230)" text-anchor="middle">time</text>
<g marker-end="url(#edge-serial-arrow)">
<path class="e is-accent" d="M204 86 H474"/><path class="e is-dashed" d="M476 116 H206"/>
<path class="e is-accent" d="M204 196 H474"/><path class="e is-dashed" d="M476 246 H206"/>
<path class="e is-accent" d="M204 300 H474"/><path class="e is-dashed" d="M476 330 H206"/>
</g>
<rect class="bar is-muted" x="476" y="80" width="8" height="26" rx="2"/>
<rect class="bar is-muted" x="196" y="124" width="8" height="48" rx="2"/>
<rect class="bar is-muted" x="476" y="190" width="8" height="46" rx="2"/>
<rect class="bar is-muted" x="196" y="254" width="8" height="24" rx="2"/>
<rect class="bar is-muted" x="476" y="294" width="8" height="26" rx="2"/>
<g text-anchor="middle">
<text class="t-edge" x="340" y="79">request HTML</text><text class="t-edge" x="340" y="110">HTML</text>
<text class="t-edge" x="340" y="189">request product</text><text class="t-edge" x="340" y="240">product data</text>
<text class="t-edge" x="340" y="293">request images</text><text class="t-edge" x="340" y="324">image</text>
</g>
<g text-anchor="end">
<text class="t-sub" x="188" y="142">load JavaScript</text><text class="t-sub" x="188" y="164">hydrate component</text>
<text class="t-sub" x="188" y="270">discover image URLs</text>
</g>
<text class="t-sub" x="494" y="97">access / session checks</text>
<text class="t-sub" x="494" y="207">access / session checks</text><text class="t-sub" x="494" y="229">database reads</text>
<text class="t-sub" x="494" y="311">protected image processing</text>
<rect class="n is-solid" x="110" y="352" width="180" height="34" rx="17"/>
<text class="t t-on-solid" x="200" y="374" text-anchor="middle">paint the main image</text>
<g text-anchor="middle">
<circle class="tick" cx="56" cy="101" r="11"/><text class="t t-on-solid t-mono" x="56" y="105">1</text>
<circle class="tick" cx="56" cy="221" r="11"/><text class="t t-on-solid t-mono" x="56" y="225">2</text>
<circle class="tick" cx="56" cy="315" r="11"/><text class="t t-on-solid t-mono" x="56" y="319">3</text>
</g>
</svg>
</div>
<figcaption>Each request could start only after the previous response arrived. Three numbered round trips stand between navigation and the main image.</figcaption>
</figure>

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

<figure class="diagram">
<p class="diagram-title">The trade Smart Placement makes</p>
<div class="d-scroll" tabindex="0" role="group" aria-label="Worker placement before and after Smart Placement, scrolls sideways on small screens">
<svg class="d-svg" style="--d-min:34rem" viewBox="0 0 660 372" role="img" aria-labelledby="edge-placement-title edge-placement-desc">
<title id="edge-placement-title">Worker placement before and after Smart Placement</title>
<desc id="edge-placement-desc">Before, the Worker runs near the user and makes three long round trips to a distant database. After, the request takes one longer forwarding hop to a Worker near the database, which then makes three short round trips.</desc>
<defs><marker id="edge-placement-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z"/></marker></defs>
<text class="t-kicker" x="20" y="24">Before</text>
<rect class="zone" x="20" y="36" width="220" height="130" rx="12"/>
<rect class="zone" x="420" y="36" width="220" height="130" rx="12"/>
<text class="t-kicker" x="34" y="56">near the user</text><text class="t-kicker" x="434" y="56">near the database</text>
<rect class="n" x="36" y="86" width="80" height="44" rx="10"/>
<g text-anchor="middle"><text class="t" x="76" y="114">User</text></g>
<rect class="n is-accent" x="140" y="86" width="88" height="44" rx="10"/><rect class="n" x="520" y="86" width="100" height="44" rx="10"/>
<g text-anchor="middle"><text class="t" x="184" y="114">Worker</text><text class="t" x="570" y="114">Database</text></g>
<path class="e" d="M120 108 H136" marker-end="url(#edge-placement-arrow)"/>
<g marker-start="url(#edge-placement-arrow)" marker-end="url(#edge-placement-arrow)">
<path class="e is-accent" d="M232 94 C300 58 440 58 516 94"/>
<path class="e is-accent" d="M232 108 H516"/>
<path class="e is-accent" d="M232 122 C300 158 440 158 516 122"/>
</g>
<g text-anchor="middle"><text class="t-edge" x="374" y="100">3 long round trips</text></g>
<text class="t-kicker" x="20" y="214">After</text>
<rect class="zone" x="20" y="226" width="220" height="130" rx="12"/>
<rect class="zone" x="420" y="226" width="220" height="130" rx="12"/>
<text class="t-kicker" x="34" y="246">near the user</text><text class="t-kicker" x="434" y="246">near the database</text>
<rect class="n" x="36" y="276" width="80" height="44" rx="10"/>
<g text-anchor="middle"><text class="t" x="76" y="304">User</text></g>
<rect class="n is-accent" x="432" y="276" width="76" height="44" rx="10"/><rect class="n" x="556" y="276" width="72" height="44" rx="10"/>
<g text-anchor="middle"><text class="t" x="470" y="304">Worker</text><text class="t" x="592" y="304">DB</text></g>
<path class="e is-accent" d="M120 298 H428" marker-start="url(#edge-placement-arrow)" marker-end="url(#edge-placement-arrow)"/>
<g marker-start="url(#edge-placement-arrow)" marker-end="url(#edge-placement-arrow)">
<path class="e" d="M512 286 H552"/><path class="e" d="M512 298 H552"/><path class="e" d="M512 310 H552"/>
</g>
<g text-anchor="middle"><text class="t-edge" x="274" y="290">one longer forwarding hop</text><text class="t-edge" x="532" y="342">3 short trips</text></g>
</svg>
</div>
<figcaption>One longer forwarding hop can replace several long database round trips. Cloudflare weighs that trade on overall request duration.</figcaption>
</figure>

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

<figure class="diagram">
<p class="diagram-title">Image discovery moves forward</p>
<div class="d-scroll" tabindex="0" role="group" aria-label="When the image request starts, before and after server rendering, scrolls sideways on small screens">
<svg class="d-svg" style="--d-min:34rem" viewBox="0 0 660 256" role="img" aria-labelledby="edge-discovery-title edge-discovery-desc">
<title id="edge-discovery-title">When the image request starts, before and after server rendering</title>
<desc id="edge-discovery-desc">Before, the image request waits for HTML, JavaScript, hydration and a product request. After, the HTML already carries product data and image markup, so the image request follows it directly while JavaScript and hydration run alongside and reuse the data.</desc>
<defs><marker id="edge-discovery-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z"/></marker></defs>
<text class="t-kicker" x="20" y="32">Before</text>
<rect class="n" x="20" y="44" width="76" height="34" rx="10"/><text class="t-sub" x="58" y="65.5" text-anchor="middle">HTML</text><rect class="n" x="100" y="44" width="96" height="34" rx="10"/><text class="t-sub" x="148" y="65.5" text-anchor="middle">JavaScript</text><rect class="n" x="200" y="44" width="96" height="34" rx="10"/><text class="t-sub" x="248" y="65.5" text-anchor="middle">hydration</text><rect class="n" x="300" y="44" width="130" height="34" rx="10"/><text class="t-sub" x="365" y="65.5" text-anchor="middle">product request</text><rect class="n is-solid" x="434" y="44" width="130" height="34" rx="10"/><text class="t t-on-solid" x="499" y="65.5" text-anchor="middle">image request</text>
<path class="e is-faint is-dashed" d="M434 40 V124 M274 112 V184"/>
<path class="e is-accent" d="M430 118 H280" marker-end="url(#edge-discovery-arrow)"/>
<text class="t-edge" x="356" y="110" text-anchor="middle">starts earlier</text>
<text class="t-kicker" x="20" y="136">After</text>
<rect class="n" x="20" y="148" width="250" height="34" rx="10"/><text class="t-sub" x="145" y="169.5" text-anchor="middle">HTML + product data + image markup</text><rect class="n is-solid" x="274" y="148" width="130" height="34" rx="10"/><text class="t t-on-solid" x="339" y="169.5" text-anchor="middle">image request</text>
<rect class="n" x="274" y="190" width="96" height="30" rx="10"/><text class="t-sub" x="322" y="209.5" text-anchor="middle">JavaScript</text><rect class="n is-ghost" x="374" y="190" width="170" height="30" rx="10"/><text class="t-sub" x="459" y="209.5" text-anchor="middle">hydration reuses data</text>
<path class="e is-faint" d="M20 242 H640" marker-end="url(#edge-discovery-arrow)"/>
<text class="t-edge" x="636" y="234" text-anchor="end">time · not to scale</text>
</svg>
</div>
<figcaption>Server-rendered catalogue content lets the browser find the hero image in the first HTML response. Hydration still runs, but it no longer stands between navigation and the image.</figcaption>
</figure>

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

<figure class="diagram">
<p class="diagram-title">Placeholders only where they help</p>
<div class="d-scroll" tabindex="0" role="group" aria-label="Blur placeholder requests across a 24-card listing, before and after, scrolls sideways on small screens">
<svg class="d-svg" style="--d-min:34rem" viewBox="0 0 660 340" role="img" aria-labelledby="edge-placeholders-title edge-placeholders-desc">
<title id="edge-placeholders-title">Blur placeholder requests across a 24-card listing, before and after</title>
<desc id="edge-placeholders-desc">Before, all 24 mounted cards request a blur placeholder, including offscreen cards. After, offscreen and already loaded cards make no placeholder request, visible cards that are still loading request one, and a placeholder still pending when its full image is ready is cancelled.</desc>
<defs><marker id="edge-placeholders-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z"/></marker></defs>
<text class="t-kicker" x="20" y="26">Before</text><text class="t-kicker" x="360" y="26">After</text>
<rect class="e is-accent is-dashed" x="14" y="54" width="292" height="120" rx="8"/>
<text class="t-kicker" x="306" y="46" text-anchor="end">viewport</text>
<rect class="n" x="20" y="60" width="40" height="50" rx="4"/><circle class="tick" cx="50" cy="70" r="5"/><rect class="n" x="68" y="60" width="40" height="50" rx="4"/><circle class="tick" cx="98" cy="70" r="5"/><rect class="n" x="116" y="60" width="40" height="50" rx="4"/><circle class="tick" cx="146" cy="70" r="5"/><rect class="n" x="164" y="60" width="40" height="50" rx="4"/><circle class="tick" cx="194" cy="70" r="5"/><rect class="n" x="212" y="60" width="40" height="50" rx="4"/><circle class="tick" cx="242" cy="70" r="5"/><rect class="n" x="260" y="60" width="40" height="50" rx="4"/><circle class="tick" cx="290" cy="70" r="5"/><rect class="n" x="20" y="118" width="40" height="50" rx="4"/><circle class="tick" cx="50" cy="128" r="5"/><rect class="n" x="68" y="118" width="40" height="50" rx="4"/><circle class="tick" cx="98" cy="128" r="5"/><rect class="n" x="116" y="118" width="40" height="50" rx="4"/><circle class="tick" cx="146" cy="128" r="5"/><rect class="n" x="164" y="118" width="40" height="50" rx="4"/><circle class="tick" cx="194" cy="128" r="5"/><rect class="n" x="212" y="118" width="40" height="50" rx="4"/><circle class="tick" cx="242" cy="128" r="5"/><rect class="n" x="260" y="118" width="40" height="50" rx="4"/><circle class="tick" cx="290" cy="128" r="5"/><rect class="n" x="20" y="176" width="40" height="50" rx="4" opacity="0.5"/><circle class="tick" cx="50" cy="186" r="5" opacity="0.5"/><rect class="n" x="68" y="176" width="40" height="50" rx="4" opacity="0.5"/><circle class="tick" cx="98" cy="186" r="5" opacity="0.5"/><rect class="n" x="116" y="176" width="40" height="50" rx="4" opacity="0.5"/><circle class="tick" cx="146" cy="186" r="5" opacity="0.5"/><rect class="n" x="164" y="176" width="40" height="50" rx="4" opacity="0.5"/><circle class="tick" cx="194" cy="186" r="5" opacity="0.5"/><rect class="n" x="212" y="176" width="40" height="50" rx="4" opacity="0.5"/><circle class="tick" cx="242" cy="186" r="5" opacity="0.5"/><rect class="n" x="260" y="176" width="40" height="50" rx="4" opacity="0.5"/><circle class="tick" cx="290" cy="186" r="5" opacity="0.5"/><rect class="n" x="20" y="234" width="40" height="50" rx="4" opacity="0.5"/><circle class="tick" cx="50" cy="244" r="5" opacity="0.5"/><rect class="n" x="68" y="234" width="40" height="50" rx="4" opacity="0.5"/><circle class="tick" cx="98" cy="244" r="5" opacity="0.5"/><rect class="n" x="116" y="234" width="40" height="50" rx="4" opacity="0.5"/><circle class="tick" cx="146" cy="244" r="5" opacity="0.5"/><rect class="n" x="164" y="234" width="40" height="50" rx="4" opacity="0.5"/><circle class="tick" cx="194" cy="244" r="5" opacity="0.5"/><rect class="n" x="212" y="234" width="40" height="50" rx="4" opacity="0.5"/><circle class="tick" cx="242" cy="244" r="5" opacity="0.5"/><rect class="n" x="260" y="234" width="40" height="50" rx="4" opacity="0.5"/><circle class="tick" cx="290" cy="244" r="5" opacity="0.5"/>
<rect class="e is-accent is-dashed" x="354" y="54" width="292" height="120" rx="8"/>
<text class="t-kicker" x="646" y="46" text-anchor="end">viewport</text>
<rect class="n" x="360" y="60" width="40" height="50" rx="4"/><rect class="bar is-muted" x="365" y="78" width="30" height="26" rx="2" opacity="0.6"/><rect class="n" x="408" y="60" width="40" height="50" rx="4"/><circle class="tick" cx="438" cy="70" r="5"/><rect class="n" x="456" y="60" width="40" height="50" rx="4"/><rect class="bar is-muted" x="461" y="78" width="30" height="26" rx="2" opacity="0.6"/><rect class="n" x="504" y="60" width="40" height="50" rx="4"/><rect class="bar is-muted" x="509" y="78" width="30" height="26" rx="2" opacity="0.6"/><rect class="n" x="552" y="60" width="40" height="50" rx="4"/><circle class="tick" cx="582" cy="70" r="5" opacity="0.35"/><path class="e" d="M577 75 L587 65"/><rect class="n" x="600" y="60" width="40" height="50" rx="4"/><rect class="bar is-muted" x="605" y="78" width="30" height="26" rx="2" opacity="0.6"/><rect class="n" x="360" y="118" width="40" height="50" rx="4"/><circle class="tick" cx="390" cy="128" r="5"/><rect class="n" x="408" y="118" width="40" height="50" rx="4"/><rect class="bar is-muted" x="413" y="136" width="30" height="26" rx="2" opacity="0.6"/><rect class="n" x="456" y="118" width="40" height="50" rx="4"/><rect class="bar is-muted" x="461" y="136" width="30" height="26" rx="2" opacity="0.6"/><rect class="n" x="504" y="118" width="40" height="50" rx="4"/><circle class="tick" cx="534" cy="128" r="5"/><rect class="n" x="552" y="118" width="40" height="50" rx="4"/><rect class="bar is-muted" x="557" y="136" width="30" height="26" rx="2" opacity="0.6"/><rect class="n" x="600" y="118" width="40" height="50" rx="4"/><rect class="bar is-muted" x="605" y="136" width="30" height="26" rx="2" opacity="0.6"/><rect class="n" x="360" y="176" width="40" height="50" rx="4" opacity="0.5"/><rect class="n" x="408" y="176" width="40" height="50" rx="4" opacity="0.5"/><rect class="n" x="456" y="176" width="40" height="50" rx="4" opacity="0.5"/><rect class="n" x="504" y="176" width="40" height="50" rx="4" opacity="0.5"/><rect class="n" x="552" y="176" width="40" height="50" rx="4" opacity="0.5"/><rect class="n" x="600" y="176" width="40" height="50" rx="4" opacity="0.5"/><rect class="n" x="360" y="234" width="40" height="50" rx="4" opacity="0.5"/><rect class="n" x="408" y="234" width="40" height="50" rx="4" opacity="0.5"/><rect class="n" x="456" y="234" width="40" height="50" rx="4" opacity="0.5"/><rect class="n" x="504" y="234" width="40" height="50" rx="4" opacity="0.5"/><rect class="n" x="552" y="234" width="40" height="50" rx="4" opacity="0.5"/><rect class="n" x="600" y="234" width="40" height="50" rx="4" opacity="0.5"/>
<circle class="tick" cx="26" cy="318" r="5"/><text class="t-sub" x="38" y="322">placeholder request</text>
<circle class="tick" cx="206" cy="318" r="5" opacity="0.35"/><path class="e" d="M201 323 L211 313"/><text class="t-sub" x="218" y="322">cancelled, full image ready</text>
<rect class="bar is-muted" x="430" y="308" width="16" height="18" rx="2" opacity="0.6"/><text class="t-sub" x="454" y="322">full image shown</text>
</svg>
</div>
<figcaption>Before, every mounted card asked for a blur placeholder, including offscreen cards. After, only visible images that are still loading request one. Card states here are illustrative.</figcaption>
</figure>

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

<figure class="diagram">
<p class="diagram-title">One access check instead of two</p>
<div class="d-scroll" tabindex="0" role="group" aria-label="Access checks before forwarding an image request, before and after, scrolls sideways on small screens">
<svg class="d-svg" style="--d-min:34rem" viewBox="0 0 660 262" role="img" aria-labelledby="edge-access-title edge-access-desc">
<title id="edge-access-title">Access checks before forwarding an image request, before and after</title>
<desc id="edge-access-desc">Before, the web Worker calls the settings endpoint, then the public session endpoint, then the image API. After, it makes one access-context request that combines settings with native session verification, then calls the image API.</desc>
<defs><marker id="edge-access-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z"/></marker></defs>
<text class="t-kicker" x="20" y="26">Before</text>
<rect class="n" x="20" y="40" width="90" height="52" rx="10"/><rect class="n" x="150" y="40" width="130" height="52" rx="10"/><rect class="n" x="320" y="40" width="130" height="52" rx="10"/><rect class="n is-accent" x="490" y="40" width="140" height="52" rx="10"/>
<g text-anchor="middle"><text class="t" x="65" y="71">web</text><text class="t" x="215" y="62">settings</text><text class="t-sub" x="215" y="81">HTTP</text><text class="t" x="385" y="62">session</text><text class="t-sub" x="385" y="81">public HTTP</text><text class="t" x="560" y="71">image API</text></g>
<g marker-end="url(#edge-access-arrow)"><path class="e" d="M110 66 H146"/><path class="e" d="M280 66 H316"/><path class="e" d="M450 66 H486"/></g>
<path class="e is-accent" d="M150 104 V112 H450 V104"/>
<text class="t-edge" x="300" y="130" text-anchor="middle">2 access-check round trips per image</text>
<text class="t-kicker" x="20" y="172">After</text>
<rect class="n" x="20" y="186" width="90" height="52" rx="10"/><rect class="n is-accent" x="150" y="186" width="300" height="52" rx="10"/><rect class="n is-accent" x="490" y="186" width="140" height="52" rx="10"/>
<g text-anchor="middle"><text class="t" x="65" y="217">web</text><text class="t" x="300" y="208">access context</text><text class="t-sub" x="300" y="227">settings + native session verification</text><text class="t" x="560" y="217">image API</text></g>
<g marker-end="url(#edge-access-arrow)"><path class="e" d="M110 212 H146"/><path class="e" d="M450 212 H486"/></g>
</svg>
</div>
<figcaption>Each image used to cost two access-check HTTP round trips and spend part of the public session endpoint's rate-limit budget. One request-scoped lookup now does both jobs.</figcaption>
</figure>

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
