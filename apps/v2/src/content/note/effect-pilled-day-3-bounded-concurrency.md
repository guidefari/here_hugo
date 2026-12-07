---
title: "Day #3 of sales till BK is effect pilled"
date: 2026-12-05
description: "Three import scenarios in TypeScript and Effect: compare the code you have to write and maintain."
tags: [effect, typescript]
draft: false
series: effect-pilled
series_order: 3
code_walkthrough: day-03-bounded-concurrency
---

A user imports 5,000 products. I don't want 5,000 requests starting at once.

<div data-code-walkthrough></div>

First a TypeScript worker pool, then the same behaviour with Effect. Run the import, change the concurrency, and cancel it while products are loading.
