---
title: "Day #1 of sales till BK is effect pilled"
date: 2026-12-03
description: "Retrying one idempotent GET in plain TypeScript and in Effect, and asking what each version's type tells a caller about failure."
tags: [effect, typescript]
draft: false
series: effect-pilled
series_order: 1
code_walkthrough: day-01-fetch-retry
---

I've heard a few people say this over the years: "Effect is TypeScript's missing standard library." Over this series of posts, I'm going to try to show you why.

I've also said a few times that Effect is the first dependency I install in any new TypeScript codebase.

First up: retrying a failed GET, and keeping track of what can go wrong.

The walkthrough below builds the same retry policy twice, plain TypeScript first, then Effect:

- **One** attempt plus up to **three** retries of an idempotent `GET`.
- Retry only rejected fetches and HTTP `502`, `503` or `504`.
- Wait a random delay below `250ms`, then `500ms`, then `1s`.
- Parse `JSON` after the retry, so a bad body never triggers another request.

<div data-code-walkthrough></div>

Both versions behave the same. What differs is where the failure contract lives. `Promise<Response>` has no type parameter for rejections. You can write the contract down yourself, in a doc comment or by returning an explicit `Result` union that TypeScript will check. But when the function gains a new failure or a new dependency, someone has to update that contract by hand. That takes discipline, and discipline doesn't scale.

Dillon Mulroy makes this point about server-side TypeScript around seven minutes into [his Effect podcast episode](https://effect.website/podcast/episodes/from-skeptic-to-advocate-scaling-effect-at-vercel-with-dillon-mulroy) ([video at 7:13](https://youtu.be/rPKohHGPqCY?t=433)): it works when everyone stays disciplined, that doesn't hold across an organization, and the error states are what get neglected.

In Effect, the modeled failures ride along in the error channel as you compose. It doesn't prevent defects, and a bug can still throw. But `NetworkError | HttpError` stays in the type without anyone maintaining it.

[Run both versions in the examples repo](https://github.com/guidefari/effect-pilled/tree/main/packages/day-01-fetch-retry).
