---
name: contract-first-effect-walkthroughs
subject: Effect walkthrough examples that depend on a service, such as an
  external model provider
requirement: Design the caller-facing API first. Prefer a Context.Service
  contract and a Layer that supplies its implementation. Show how the caller
  uses the contract, express meaningful outcomes in the return and error types,
  and keep implementation-specific dependencies and mechanics in the Layer.
purpose: Let readers understand the caller’s decisions from the API without
  having to follow transport or resource-management code.
---
Day 4: openReply can fail with Unavailable or ReplyFailed while opening. Once text arrives, the returned stream can only fail with ReplyFailed. The Layer owns the first read and the caller can express fallback with Effect.catchTag.