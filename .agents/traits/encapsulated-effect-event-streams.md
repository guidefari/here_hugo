---
name: encapsulated-effect-event-streams
subject: Event-source interfaces of Effect services
requirement: Expose consumer-facing events as Streams while keeping producer
  queues, mutable refs, and their mutation authority private to the
  implementation or an intentional test service. Consumers should not need
  producer mechanics to observe events.
purpose: Preserve service encapsulation and keep event consumption independent
  of production machinery.
---
Source: ~/dotfiles/agents/.agents/skills/coding-standards/references/effect/references/STREAMS.md, Queues, PubSub, And SubscriptionRef.