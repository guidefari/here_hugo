---
name: encapsulate-reply-stream-completion
subject: Effect walkthrough APIs that expose streamed reply text to application code
requirement: Have the reply reader expose a stream of text with typed failures.
  Handle provider completion and failure events inside the reader, including a
  missing required completion event at EOF. Callers should be able to consume
  text without checking protocol events.
purpose: Keep callers from accidentally treating a partial answer as complete
  when they forget a protocol check.
---
