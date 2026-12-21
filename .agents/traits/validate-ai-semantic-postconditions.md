---
name: validate-ai-semantic-postconditions
subject: Structured model output used by application operations
requirement: After schema validation, verify application-specific semantic
  postconditions that depend on the input or domain rules before accepting model
  output. Reject semantically invalid results through a meaningful typed
  failure; schema-valid shape alone does not establish correctness.
applicability: Add checks for concrete operation requirements, not speculative
  validators or claims that deterministic checks prove arbitrary model output
  true.
purpose: Prevent structurally valid model responses from violating the
  operation's actual contract.
---
Reference: https://github.com/backpine/effect-worker-mono/blob/71cd2a70d3695f479c7c5d851f45fc22b2d76fa4/packages/ai/src/operations/draft-email/run.ts. MissingEmailFacts rejects drafts omitting required input facts after structured-output validation.