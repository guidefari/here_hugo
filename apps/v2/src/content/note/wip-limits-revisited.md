---
title: "WIP Limits, Revisited"
date: 2026-11-29
description: ""
tags: [note, process, wip]
images: ["https://og.guidefari.com/og-image?title=WIP%20Limits%2C%20Revisited"]
---

TL;DR - For one week, I'm making a pact to work on **one bounded[^bounded] deliverable at a time**.
Bit of an extreme position, this note explores how that could look.

Judging by how much I've written on [this topic in the past](/tags/wip), it's clearly something I care quite a bit about.

## How this started

This started with wanting to limit the number of LLM sessions I had running. I had so many agent tabs open that I kept losing track of what I was working on and which session had the thing I wanted to pick up again.

I even started building semantic search tools for my sessions. I'd remember working on something related to a problem, then have to go looking for the conversation. I was building tooling to help me keep doing more things than I could keep track of.

Sometimes I'd rediscover something I'd been working on two or three days earlier and think, "Oh fuck, I forgot about this." It had felt important two or three days earlier, and I'd feel bad that I'd forgotten about it.

So I started wondering "what would happen if I stuck to one session at a time?" I'd spend less time searching for work I'd already started. As I thought about it, I wanted to try the same limit on whatever I was taking on, whether or not an LLM was involved.

## Why do WIP limits exist in the first place

I went through my old notes, and a lot has been said about how WIP limits apply in the context of teams.
This is my first written exploration on the topic on an individual level.

A few bullet points on its purpose and value prop in team settings:

- Finish more work before starting something new. Work that's nearly done still hasn't delivered value to anyone.
- Reduce context switching. Having more tasks open doesn't mean the team is getting more done.
- Make bottlenecks visible. If work keeps piling up in review or QA, starting more development won't fix that.
- Encourage teammates to help finish existing work, rather than treating their own task list as the only priority.
- Shorten the time between starting work and getting it into users' hands, so the team can get feedback sooner.

The limit itself isn't the goal. It's a way to expose what's slowing delivery down, then do something about it.

## Personal reflections

My brain spawns more side-quests than I can practically keep up with. My side-quests got side-quests.

![Xzibit: Yo dawg, I heard you like side-quests, so I put side-quests in your side-quests.](/images/wip-side-quests-yo-dawg.gif)

I'm also not a big fan of context switching, I pay a lot of [activation energy](https://fs.blog/activation-energy/) when starting stuff.

It's much easier to start things than it is to drive them to 100% completion. It's a well known phenomena in software, "the last 10% of a project is 90% of the work" or something like that.
Thus, this pact is also an exercise in discipline for me.

Sometimes starting more lets me postpone the difficult decision about what matters most. I can work hard on several things without choosing which one deserves my attention now.

## What I hope to get out of this

I want fewer things on the go. I can keep exploring my interests without turning every idea into something I have to finish.

Most of what I work on involves an LLM. While an agent is busy, it's tempting to start another task. Eventually I have several things waiting for me to review, and I'm back to switching between them.

My bet is that working on one bounded[^bounded] deliverable at a time will mean:

- Less energy spent rebuilding context and deciding what to work on.
- Less time coordinating agents and more attention on the actual work.
- More things brought to a useful finish, rather than lots of things progressing halfway.
- Being more present with what I've chosen to do.

I can still have ideas. Capturing one doesn't mean committing to deliver it.

## A one-week pact

In _[Tiny Experiments](https://nesslabs.com/book)_, Anne-Laure Le Cunff describes a pact as a repeatable action you commit to for a set period. The commitment is to the action, not a guaranteed outcome. Her [PACT framework](https://nesslabs.com/smart-goals-pact) focuses on actions that are purposeful, actionable, continuous, and trackable.

**For one week, I will work on one bounded[^bounded] deliverable at a time.**

- Before starting, I'll define what done looks like. A deliverable isn't an entire ongoing project.
- Waiting for an agent still counts as work in progress.
- Replying to messages and doing bounded[^bounded] reviews of someone's work are fine. If a review needs substantial investigation, I'll treat that as a separate task.
- New ideas go into an inbox, not straight into execution.
- Before taking on another deliverable, I'll finish the current one or explicitly pause it and leave a clear next step.

Each day, I'll briefly check whether I followed the constraint and what made it easy or difficult.

After a week, I'll revisit: what did I finish, how scattered did I feel, and how much energy went into deciding and coordinating? Then I'll decide whether to persist, pause, or adjust the experiment.

## Closing remarks

It felt good to make time for this one. I haven't written (by hand) in a while.
I had one Zed tab and one opencode tab for research, music in the headphones, and nothing else going on. As intended 😄
Keen to see the systems I build around supporting this constraint.

# Related reading

## WIP limits, lean and delivery flow

- [On WIP Limits](/wip-limits)
- [Flow of Value through a system](/flow-of-value)
- [Dan North - Value of Flow](/dn-flow)
- [Implementing Lean Software Development](/lean)
- [Book Notes: Accelerate](/accelerate)
- [Accelerate notes cont. : Maturity vs Capabilities model](/maturity-vs-capability)

## Prioritisation and team capacity

- [On Assigning your team to full capacity](/slack)
- [On Prioritising](/on-prioritising)
- [Pull Requests & WIP](/on-prs)
- [On Speed at all cost](/speed)

## Focus, activation energy and getting started

- [Flow state](/flow)
- [The Battery](https://cate.blog/2022/03/07/the-battery/)
- [How to Do Great Work, Paul Graham](https://paulgraham.com/greatwork.html)
- [How I Got My Brain Back, Brie Wolfson](https://every.to/superorganizers/how-i-got-my-brain-back)

## Pacts and tiny experiments

- [Tiny Experiments, Anne-Laure Le Cunff](https://nesslabs.com/book)
- [SMART goals are not so smart: make a PACT instead](https://nesslabs.com/smart-goals-pact)

[^bounded]: By bounded, I mean deciding what's included and when to stop before starting. "Publish this article", not "work on my blog". For a code review: review the PR, flag follow-up work, don't take on implementing it. Bounded doesn't mean I know exactly how long it will take.
