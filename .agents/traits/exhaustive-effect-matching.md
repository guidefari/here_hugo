---
name: exhaustive-effect-matching
subject: Discriminated unions in Effect code
requirement: Use exhaustive Effect matchers so adding a variant requires
  handling it. Simple boolean guards are exempt.
purpose: Prevent newly added variants from silently falling through.
---
