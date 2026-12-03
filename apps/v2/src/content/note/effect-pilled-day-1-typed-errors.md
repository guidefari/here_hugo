---
title: "Day #1 of sales till BK is effect pilled"
date: 2026-12-03
description: "Retrying one idempotent GET in plain TypeScript and in Effect, and asking what each version's type tells a caller about failure."
tldr: >-
  I've heard a few people say this over the years: "Effect is TypeScript's missing standard library."
  Over this series of posts, I'm going to try to show you why.
  I've also said a few times that Effect is the first dependency I install in any new TypeScript codebase.
  Each post takes a common problem in production TypeScript, with a focus on correctness, error handling, and the edge cases production finds for you.
  Day 1 is deliberately small: retry one GET, then ask what its type tells a caller about how it can fail.
tags: [effect, typescript]
draft: false
series: effect-pilled
series_order: 1
code_walkthrough: day-01-fetch-retry
---

## Same behavior, different contract

Both versions run the same policy: one attempt plus three retries, only for rejected fetches and HTTP 502, 503 or 504, with full jitter below 250ms, 500ms, then 1s. JSON parsing happens after the retry, so a bad body never triggers another request.

What differs is where the failure contract lives. `Promise<Response>` has no type parameter for rejections. You can write the contract down yourself, in a doc comment or by returning an explicit `Result` union that TypeScript will check. But when the function gains a new failure or a new dependency, someone has to update that contract by hand. That takes discipline, and discipline doesn't scale.

Dillon Mulroy makes this point about server-side TypeScript around seven minutes into [his Effect podcast episode](https://effect.website/podcast/episodes/from-skeptic-to-advocate-scaling-effect-at-vercel-with-dillon-mulroy) ([video at 7:13](https://youtu.be/rPKohHGPqCY?t=433)): it works when everyone stays disciplined, that doesn't hold across an organization, and the error states are what get neglected.

In Effect, the modeled failures ride along in the error channel as you compose. It doesn't prevent defects, and a bug can still throw. But `NetworkError | HttpError` stays in the type without anyone maintaining it.

[Run both versions in the examples repo](https://github.com/guidefari/effect-pilled/tree/main/packages/day-01-fetch-retry).
