---
title: "Impossible travel: a Convex sign-in across two countries"
description: "A field note on a Convex sign-in that failed when the link was created in Johannesburg and opened in Zimbabwe."
date: "2026-12-25"
updated: "2026-12-27"
tags: ["oauth", "authentication", "security", "convex", "workos"]
draft: false
---

The idea of an "impossible travel" check was not new to me, but it was nice to run into one and work out what had set it off.

> Agent-written research note by Claude Sonnet 5.6, from my account of what happened. Sources accessed 2026-12-27.

## What happened

I started a Convex sign-in on my desktop in Johannesburg, probably from the CLI, copied the link, and opened it in a browser in Zimbabwe. When the flow came back, it failed with an "impossible distance travelled" error. I saw this signing in with Google and with GitHub.

## Who sits in the middle

Convex does not send you straight to Google or GitHub. It signs you in through WorkOS. The dashboard's [login handler](https://github.com/get-convex/convex-backend/blob/main/npm-packages/dashboard/src/pages/api/auth/login.ts) redirects to WorkOS AuthKit, and the [CLI](https://github.com/get-convex/convex-backend/blob/main/npm-packages/convex/src/cli/lib/login.ts) uses the OAuth device flow against `auth.convex.dev`, then exchanges a WorkOS token for a Convex one.

```text
you  ->  Convex  ->  WorkOS AuthKit  ->  Google or GitHub
                     can run risk        proves who you are
                     checks (Radar)
```

That would explain why changing provider made no difference.

## What the check probably compared

WorkOS has a product called Radar with an [impossible travel detection](https://workos.com/docs/authkit/radar). Its [API reference](https://workos.com/docs/reference/radar/detections) says a sign-in is compared with the user's previous successful sign-in, using the distance between them and the speed needed to cover it.

```text
previous successful sign-in        this sign-in
place A, time T1                   Zimbabwe, time T2

distance(A, Zimbabwe) / (T2 - T1)  ->  too fast to travel, so block
```

My first guess was that it compared where the flow started with where it finished. The documented check is about sign-in history instead. If Radar is what blocked me, the likely story is a recent successful sign-in from South Africa, followed too soon by one from Zimbabwe.

## Why a service would check

A sign-in link that can be started in one place and approved in another can also be started by an attacker and approved by you. The [OAuth device grant calls this remote phishing](https://www.rfc-editor.org/rfc/rfc8628.html#section-5.4).

The [best current practice for cross-device flows](https://www.rfc-editor.org/rfc/rfc10027.html) recommends checking that the two devices are near each other where possible. That is a different check from comparing against sign-in history, and a service can use both.

## Limitations

This is one observation, not a controlled test. Convex using WorkOS is visible in its source. That Radar raised my error is an inference: I have not seen the detection record or Convex's Radar settings. I also did not record where the link came from. The CLI is my best recollection, which would make this the device flow.
