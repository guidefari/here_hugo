# Proposal: walkthroughs on a phone

Not built. Needs a yes from the owner.

## The problem

Day 3, step 7, at 390 by 664 (iPhone Safari with its bars showing). The page shares one screen between code, demo and text, and each scrolls on its own:

- Code: 95px tall. It needs 189px.
- Text: 109px tall. It needs 339px.
- The demo sits between the code and the text that explains it.

The same thing shows in iPhone Safari (iOS 27 simulator, 23 December 2026).

## The change

On a portrait phone up to 40rem wide, use one scroll for the whole step, in reading order: text, all the code, then the demo. The step bar stays at the bottom. Desktop, tablet and landscape do not change.

In a throwaway copy, step 7 then showed the full title and text plus the start of the code on the first screen. One scroll showed all eight lines of code and the whole demo together. Text and code sizes stay as they are.

```css
@media (max-width: 40rem) and (orientation: portrait) {
  .code-walkthrough.is-presentation:not(.is-text-only, .is-expanded) {
    display: flex;
    flex-direction: column;
    overflow-y: auto;
  }
}
```

The text, code and demo then take their natural height, with `order` 1, 2 and 3. The step bar gets `position: sticky; bottom: 0`.

## Still open

- Long lines still scroll sideways. Wrapping would break the line highlights.
- Changing step should scroll back to the top. `mount.ts` scrolls the code box today, so it needs a small change.
- While the demo runs, it highlights a line of code. On a short phone that line can be off screen. Every step with a demo needs checking.
- Check Days 1 to 4, reduced motion, keyboard steps and the Expand button.
