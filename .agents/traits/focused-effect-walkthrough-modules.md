---
name: focused-effect-walkthrough-modules
subject: The layout of runnable Effect examples displayed in code walkthroughs.
requirement: Keep the operation being taught and its key decisions visible
  together in a short, domain-focused source file. Place a single-use handler at
  or near its call site. Move unrelated setup and transport code out of the
  displayed operation.
applicability: Use this for Effect walkthrough slides and their playground
  source. Keep setup visible when setup is the lesson.
purpose: Readers can follow the operation without scrolling between a distant
  declaration and its use.
---
Day 4 shows reply/read.ts with the event match inside Stream.runForEach. See https://github.com/backpine/effect-worker-mono and https://ratstack.sh/lore/structure-effect-by-domain.