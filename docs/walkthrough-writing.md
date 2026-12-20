# Writing code walkthroughs

How to write and present the step-by-step code walkthroughs (the "Day N" Effect posts). These rules come from editing Day 2 (cancellation). Steps live in `apps/v2/src/components/code-walkthrough/day-*.ts`.

## Scope and reading time

- Aim for a 10–15 minute commitment. Less is better.
- Teach one concept thoroughly, not several concepts briefly. Leave the reader with one new way to see the problem.
- Be comprehensive about that concept's behaviour, limits and fair comparison. Move adjacent topics to follow-ups instead of extending the lesson.
- For comparisons, group by scenario: state the requirement, show TypeScript, then show Effect. Keep inputs and outcomes matched. Explain which code the library lets us stop maintaining; use the animation to prove the comparison, not as the subject of the lesson.
- Conclude with the code-maintenance benefit, not another account of how the demo ran. Acknowledge existing TypeScript libraries where relevant.
- Choose the presentation to suit the concept. Effect UI-controlled SVGs, animation paths, counters and other interactive views are welcome when they explain more clearly than a code pane and timeline alone.
- Visuals must explain actual behaviour, not just decorate it. Keep execution-linked views distinct from illustrative diagrams.

## Step types and titles

Every step is one of a few kinds. Give each kind one title shape and keep it consistent, so the title list reads as the story.

| Kind | Title shape | Example |
| --- | --- | --- |
| Code step | A command naming the change visible in the code | `Pass the signal to runPromise` |
| Concept step shown on code | A command describing what the code does | `Process up to three products at a time` |
| Scenario (live run) | `Scenario: user <does something> <when>` | `Scenario: user leaves during a request` |
| Real-world case | `Example: user <does something>` | `Example: user cancels a big import` |
| Section opener | A short label for what comes next | `Other times to cancel` |
| Wrap-up | Short label | `TL;DR` |

- Name the change, not the topic: "Make sleep listen to the signal" beats "A sleep that listens".
- Never tell steps apart with vague suffixes like ", again" or ", with a signal". Say what differs: "signal on fetch only", "signal on sleep too".
- Lead examples with the user's action. It is the reason the reader should care.
- Name the things on screen, not an abstraction of them: "while products 4–6 fetch", not "while the second group loads".
- Renaming a title is a lookup change. Update tests, `scripts/verify-cancellation-demo.ts` and any `links[].target` in the same commit.

## Sentences

- Do not leave out the word that carries the meaning. "and more to keep up with" left out "more what"; "and even more to maintain" closes the gap.
- Cut filler that only points at what is already on screen ("Here are three common cases.").
- Tease later topics in one short sentence ("We'll dig into how it works at a later stage.") and move on.
- Check technical claims against the source before shipping them. If the reason is subtle, the wording usually needs a caveat.
- Keep the author's voice where the post reacts ("idk about you, this is a very ugly function"). Tidy the sentences that make an argument, not the personality.

## Earn every step

- A step must answer a question the reader already has. If it corrects a mistake nobody made yet, cut it or set up the mistake first.
- A live run needs something to compare against. Replaying the previous step's run with a different file open teaches nothing; fold the point into that step as one sentence.

## Shape of an example step

1. **Situation:** a user action and why it matters ("saves tracks they asked you not to").
2. **Mechanism:** what the code on screen does about it.
3. **Outcome list:** what happens to each piece of work (finished, interrupted, never started).

A section opener states the general rule first ("when nobody needs the result anymore, stop the work"), so the examples read as cases of one idea.

## Write idiomatic Effect

- In Effect examples, match discriminated unions exhaustively. Use `Match.tagsExhaustive` for `_tag`, `Match.discriminatorsExhaustive("type")` for a `type` field, or a dedicated matcher such as `Exit.match`. Adding a variant should make TypeScript flag any missing handler.
- Keep simple guards such as `if (!response.ok)` when they make a single condition clear. Apply the same standard to slide code and downloadable Effect examples. Keep the plain TypeScript alternatives independent of Effect.
- Keep the operation and its key decisions together on screen. Group code by domain, following [Ratstack](https://ratstack.sh/lore/structure-effect-by-domain) and [Effect Worker Monorepo](https://github.com/backpine/effect-worker-mono/tree/a24ad4dd0df54469f3ff3ec82fb67682d1407f2c). In Day 4, `src/reply/read.ts` turns a response into a stream of text. `src/protocol.ts` decodes the response and `src/consume.ts` owns the request.
- When an example depends on an external capability, show the `Context.Service` contract alongside the caller’s decision. Use the return and error types to express what the caller can do. Supply the implementation through a Layer and keep its dependencies there. For example, Day 4’s provider service can report `Unavailable` while opening a reply. The stream it returns can only report `ReplyFailed`.

## Keep the page and the code consistent

- Values in the code should match what the demo runs. If the code says `"30 seconds"` and the demo waits 1.6s, change the code to a value the demo can actually use (`"3 seconds"`) rather than explaining the gap in a footnote.
- Demos run the real program. The note under a timeline says what is simulated (timers, network) and nothing more.

## Presentation

- **Make changed text visible.** When a step adds paragraphs, every new paragraph gets the current-paragraph emphasis, and earlier ones stay readable. Readers miss text that changes quietly.
- **Put a comment where the code it's about is on screen.** A reaction to `sleep.ts` belongs on a step showing `sleep.ts` (same `group`, so the code stays put), not on a later text-only step.
- **Pace animations for reading.** If you cannot follow a run and the code at the same time, it is too fast. Each trace scenario sets its own `scaleMs` so short runs fill the axis.
- **Every visual element should lead back to the code.** While a run plays, the running segment highlights its line. After it settles, hovering any segment, including "never started", highlights the line it belongs to.
- **Put controls where the eye already is.** "Run again" sits on the run's status line, not in the toolbar.
- **Keep secondary text from competing.** Outcome lists use paragraph size on code steps. Text-only steps keep the larger size.
- **Images:** serve them from `media.guidefari.com` (see the `r2-media-upload` skill), with `alt` text and a credit in the figure caption.

## Process

- Propose copy as a before/after table, get a decision, then apply it.
- Make one commit per idea (a feature, a copy pass, a test update) so each can be reverted alone.
