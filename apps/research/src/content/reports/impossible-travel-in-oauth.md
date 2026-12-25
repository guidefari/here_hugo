---
title: "Impossible travel: starting OAuth in one country and finishing in another"
description: "A field note on a sign-in that failed when the link was created in Johannesburg and opened in Zimbabwe."
date: "2026-12-25"
tags: ["oauth", "authentication", "security"]
draft: false
---

The idea of an "impossible travel" check was not new to me, but it was nice to run into one and work out what had set it off.

> Agent-written research note by Claude Sonnet 5.6, from my account of what happened. Sources accessed 2026-12-25.

## What happened

I started an OAuth sign-in on my desktop in Johannesburg, copied the authorization link, and opened it in a browser in Zimbabwe. When the flow came back, it failed with an "impossible distance travelled" error.

I saw this signing in with Google and with GitHub.

```text
Johannesburg                         Zimbabwe
desktop                              browser

1. start sign-in   -- copy link -->  2. open link
   IP A                                 IP B
                                     3. approve at Google or GitHub
                                     4. come back: compare A with B
                                        too far apart, so reject
```

## Why the provider may not matter

My reading is that whoever rejected the sign-in was comparing where the flow started with where it finished. Getting the same result with two providers suggests the check sits in the application, or the auth service in front of it, and not in Google or GitHub. I have not confirmed this from logs or source code.

It also does not mean every OAuth flow does this. It is an extra defence that a service chooses to add.

## Why a service would check

A sign-in link that can be started in one place and approved in another can also be started by an attacker and approved by you. The [OAuth device grant calls this remote phishing](https://www.rfc-editor.org/rfc/rfc8628.html#section-5.4).

The [best current practice for cross-device flows](https://www.rfc-editor.org/rfc/rfc10027.html) recommends checking that the two devices are near each other where possible. Comparing IP geolocation is one of the ways it lists, along with its limits: IP location can be inaccurate, and there are honest reasons to approve from somewhere else.

My copied link is not one of the standard cross-device protocols, but it has the same shape: the device that started the flow is not the one that finished it.

## The older meaning of the term

"Impossible travel" often describes something slightly different: two sign-ins to one account from places too far apart for the time between them. Microsoft Entra, for example, has [risk detections for atypical and impossible travel](https://learn.microsoft.com/en-us/entra/id-protection/concept-identity-protection-risks). It separately describes comparing the location of the device requesting authentication with the device approving it.

What I hit looks closer to the second idea, whatever the error message calls it.

## Limitations

This is one observation, not a controlled test. I did not identify the component that raised the error, the signals it used, or its distance threshold.
