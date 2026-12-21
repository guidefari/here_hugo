---
name: bounded-effect-stream-processing
subject: Production streams and concurrent stream processing in Effect applications
requirement: Use natural backpressure and explicitly bounded concurrent
  processing. Bound buffers and choose their overflow behavior deliberately;
  unbounded buffers require growth to be bounded elsewhere. Do not runCollect an
  unbounded production stream.
applicability: Finite test fixtures and deliberately small finite streams may use runCollect.
purpose: Prevent uncontrolled memory growth and downstream overload while
  preserving deliberate event delivery semantics.
---
Source: ~/dotfiles/agents/.agents/skills/coding-standards/references/effect/references/STREAMS.md, Consumption Chooser and Backpressure And Buffers.