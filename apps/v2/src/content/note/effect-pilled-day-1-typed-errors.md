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

I'll write a GET with retries in plain TypeScript first, then with Effect.

The rules:

- **One** attempt plus up to **three** retries of an idempotent `GET`.
- Retry only errors thrown by `fetch` and HTTP `502`, `503` or `504`.
- Wait a random delay below `250ms`, then `500ms`, then `1s`.
- Parse `JSON` after the retry, so a bad body never triggers another request.

<div data-code-walkthrough></div>

Once a production app makes requests that need retries, someone has to settle these rules. A homegrown helper brings its own option names, defaults and edge cases to learn on the next project.

Effect supplies the retry loop, scheduling API and span lifecycle. We still choose the retry policy and what to record, but we don't have to design and maintain all that plumbing too. I can bring that knowledge to the next Effect codebase and get on with the domain and business logic.

`Promise<Response>` has no type parameter for rejections. You can list the possible errors yourself, in a doc comment or as an explicit `Result` union that TypeScript will check. But when the function gains a new failure or a new dependency, someone has to update that list by hand. That takes discipline, and discipline doesn't scale.

Dillon Mulroy makes this point about server-side TypeScript around seven minutes into [his Effect podcast episode](https://effect.website/podcast/episodes/from-skeptic-to-advocate-scaling-effect-at-vercel-with-dillon-mulroy) ([video at 7:13](https://youtu.be/rPKohHGPqCY?t=433)): it works when everyone stays disciplined, and that doesn't hold across an organization.

We'll look at what an Effect actually is, and how to read its type signature, in a later post.

[Run both versions in the examples repo](https://github.com/guidefari/effect-pilled/tree/main/packages/day-01-fetch-retry).
