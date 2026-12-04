---
title: "Day #2 of sales till BK is effect pilled"
date: 2026-12-04
description: "Adding cancellation to Day 1's fetch and retry code, first in TypeScript, then with Effect."
tags: [effect, typescript]
series: effect-pilled
series_order: 2
code_walkthrough: day-02-cancellation
---

In Day 1, I added retries to a fetch request. Now I want to cancel it when I navigate away from the page.

<div data-code-walkthrough></div>

I'll start with TypeScript, then Effect. The examples cover cancelling a request, its retry wait, and larger operations such as imports, concurrent requests and background refresh.
