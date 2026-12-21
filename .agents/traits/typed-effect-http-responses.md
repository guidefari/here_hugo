---
name: typed-effect-http-responses
subject: Effect HTTP client response handling
requirement: Use Effect HTTP status matchers and schema decoding. Keep HTTP
  status, transport and decoding failures distinct in the typed error channel.
  Avoid manual promise branching and swallowing failures with
  catch-to-undefined.
purpose: Callers can handle failures without losing the cause category or
  inspecting raw responses.
---
