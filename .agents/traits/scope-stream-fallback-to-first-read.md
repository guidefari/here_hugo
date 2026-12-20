---
name: scope-stream-fallback-to-first-read
subject: Effect walkthroughs where provider fallback is allowed only before text arrives
requirement: Limit fallback to the first nonempty read. Keep subsequent reads
  outside the fallback handler, so a late failure propagates without switching
  providers. Avoid a mutable flag that tracks whether text has arrived.
purpose: Make the fallback boundary explicit and prevent two providers’ answers
  from being mixed.
---
For example, use Stream.peel with Sink.take(1), then prepend the first piece to the remaining stream.