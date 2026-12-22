# Services and Layers day: outline

Draft only. No day number yet. The prose draft is `apps/v2/src/content/note/effect-pilled-services-and-layers.md`.

## The one idea

A function should say what it needs. Effect puts that in the type, so forgetting to supply something is a compile error.

## Steps

| #   | Kind             | Title                                 | Question it answers                                  |
| --- | ---------------- | ------------------------------------- | ---------------------------------------------------- |
| 1   | Opener           | What does this import need?           | Why does testing a short function send a real email? |
| 2   | Code, TypeScript | Pass the catalog and mailer in        | Can I fix this without a library? (Yes)              |
| 3   | Code, TypeScript | Pass them through every caller        | What does that cost as the app grows?                |
| 4   | Code, Effect     | Name what the import needs            | How does a Service differ from an argument?          |
| 5   | Code, Effect     | Run it without a mailer               | Who notices when something is missing?               |
| 6   | Code, Effect     | Supply the real versions with a Layer | Where do setup and cleanup live?                     |
| 7   | Scenario         | Scenario: product 1 fails to save     | Can I test the failure without mocking an import?    |
| 8   | Wrap-up          | TL;DR                                 | When is a plain argument enough?                     |

Aim for 8 steps and 10 to 12 minutes. Keep the product import from Day 3 so readers know the code.

## Fairness checks

- Step 2 must be good TypeScript. Passing arguments is a real answer, and the wrap-up says so.
- Do not claim TypeScript misses the missing dependency in step 2. It catches it. The difference is who has to pass it along.
- Show one Layer that depends on another, or the reader will wonder why a Layer is not just an object.

## Leave out

`Layer.fresh`, memoisation, `ManagedRuntime`, config and scoped test layers. Link to the docs.

## Before it becomes a walkthrough

- Owner picks the day number and the running example.
- Turn the draft code into snapshots, with one run each for steps 6 and 7.
- Add it to `docs/effect-pilled-series.md`.
