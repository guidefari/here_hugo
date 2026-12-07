# Interactive document styles

Basic HTML styling is the default, not an opt-in. Blog posts, walkthroughs,
research readers and interactive experiments load the same element foundation
from `packages/theme/styles/elements.css`.

The foundation lives in CSS's `base` layer with low-specificity selectors.
Links have theme colours, an underline, a visited state and keyboard focus.
Headings, paragraphs, lists, emphasis, monospace elements and form controls
retain their basic semantics even outside `.prose`.

Lists get bullets, numbers and spacing only when they have no class and sit
outside a `nav`. A classed or navigation list is a component, so it keeps the
Tailwind reset.

Use classes for deliberate differences: navigation chips, resource cards,
syntax highlighting, diagrams and compact controls. Override only the
properties that differ. Do not reset all elements inside an interactive doc.

`not-prose` excludes the walkthrough player from Tailwind Typography's article
spacing and generated code punctuation. It does not exclude the shared element
foundation. Neither `.prose` nor a component-specific class is required for a
plain link to look like a link.

## Audit findings

- The blog's Tailwind reset removed native link and heading presentation.
  Article typography restored it only inside `.prose`; standalone slides had
  no equivalent baseline.
- Blog prose explicitly removed link underlines. Links now keep the shared
  underline rather than relying only on colour.
- Research had separate global link and focus rules. Those now come from the
  shared foundation, including inputs, selects and textareas.
- GPU experiments have a separate entry point and Tailwind reset. They also
  load the foundation, using their existing cyan/green palette when the blog
  palette is absent.
- The wheel atlas reset all link colours; the cover moodboard reset colours
  and underlines. Exceptions now live on their navigation controls instead.
  The moodboard maps semantic theme colours to its chosen cover palette.
- The office-hours introduction hid underlines until hover. Ordinary intro
  links now use the shared defaults.
- Walkthrough code panes, compiler-hover buttons, resource cards, navigation
  chips and research navigation already have explicit component styling.
  Those remain overrides rather than becoming the default for document text.

Run `bun scripts/verify-document-styles.ts` against the local blog and research
previews to check computed styles, actual walkthrough links, keyboard focus,
mobile layout and explicit control overrides in light and dark modes.
