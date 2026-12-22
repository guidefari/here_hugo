---
name: Listening room
description: One listener's record shop wall, with artwork first, a just-played bin and crate-divider tabs you flip through.
colors:
  bg: "#e9e9e6"
  bg-dark: "#121110"
  surface: "#ffffff"
  surface-dark: "#1b1a18"
  surface-2: "#e4e1db"
  surface-2-dark: "#252321"
  ink: "#1c1915"
  ink-dark: "#f2eee8"
  muted: "#5c554d"
  muted-dark: "#aaa298"
  line: "#d6d2ca"
  line-dark: "#312e2a"
  line-strong: "#8a8378"
  line-strong-dark: "#625c53"
  accent: "#b8391a"
  accent-dark: "#ff8052"
  accent-ink: "#ffffff"
  accent-ink-dark: "#160d09"
  accent-soft: "#f7e2d8"
  accent-soft-dark: "#3b2219"
  stamp: "#c1201b"
  stamp-dark: "#ff6a5c"
  ok: "#1d6b62"
  ok-dark: "#5cc2b4"
  divider-1: "#e0a024"
  divider-1-dark: "#e9b445"
  divider-1-ink: "#231a06"
  divider-2: "#1d6b62"
  divider-2-dark: "#4bb3a6"
  divider-2-ink: "#ffffff"
  divider-2-ink-dark: "#061714"
  divider-3: "#2f4fae"
  divider-3-dark: "#8aa2f2"
  divider-3-ink: "#ffffff"
  divider-3-ink-dark: "#0b1230"
  divider-4: "#8b3a6d"
  divider-4-dark: "#dd8fc1"
  divider-4-ink: "#ffffff"
  divider-4-ink-dark: "#2a0c1f"
typography:
  display:
    fontFamily: '"Archivo Variable", system-ui, sans-serif'
    fontSize: "clamp(1.875rem, 3.4vw, 2.75rem)"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.02em"
    fontVariation: "'wdth' 115"
  headline:
    fontFamily: '"Archivo Variable", system-ui, sans-serif'
    fontSize: "clamp(1.5rem, 2.4vw, 2.125rem)"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-0.02em"
    fontVariation: "'wdth' 115"
  title:
    fontFamily: '"Archivo Variable", system-ui, sans-serif'
    fontSize: "1.25rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 115"
  tab:
    fontFamily: '"Archivo Variable", system-ui, sans-serif'
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1
    fontVariation: "'wdth' 115"
  divider:
    fontFamily: '"Archivo Variable", system-ui, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 750
    lineHeight: 1.2
    letterSpacing: "0.01em"
    fontVariation: "'wdth' 115"
  body:
    fontFamily: '"Archivo Variable", system-ui, sans-serif'
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "'tnum'"
  entry:
    fontFamily: '"Archivo Variable", system-ui, sans-serif'
    fontSize: "1rem"
    fontWeight: 650
    lineHeight: 1.5
    fontFeature: "'tnum'"
  small:
    fontFamily: '"Archivo Variable", system-ui, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "'tnum'"
  label:
    fontFamily: '"Archivo Variable", system-ui, sans-serif'
    fontSize: "0.75rem"
    fontWeight: 650
    lineHeight: 1.4
    fontFeature: "'tnum'"
rounded:
  hairline: "2px"
  sleeve: "3px"
  tile: "4px"
  control: "6px"
  row: "8px"
  group: "9px"
  menu: "10px"
  tab: "10px 10px 0 0"
  tab-small: "8px 8px 0 0"
  dialog: "12px"
  card: "14px"
  pill: "999px"
  round: "50%"
spacing:
  "0-5": "2px"
  "1": "4px"
  "1-5": "6px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "7": "28px"
  "8": "32px"
  "9": "36px"
  "10": "40px"
  "11": "44px"
  "14": "56px"
  "16": "64px"
  "18": "72px"
  "22": "88px"
  "26": "104px"
  gutter: "clamp(16px, 4vw, 32px)"
  page-width: "1160px"
  target: "44px"
components:
  button:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.small}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "44px"
  section-tab:
    textColor: "{colors.muted}"
    typography: "{typography.tab}"
    rounded: "{rounded.tab}"
    padding: "0 18px"
    height: "46px"
  section-tab-hover:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.ink}"
  section-tab-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
  divider-tab-ochre:
    backgroundColor: "{colors.divider-1}"
    textColor: "{colors.divider-1-ink}"
    typography: "{typography.divider}"
    rounded: "{rounded.tab}"
    padding: "4px 14px 3px"
    height: "30px"
  divider-tab-teal:
    backgroundColor: "{colors.divider-2}"
    textColor: "{colors.divider-2-ink}"
  divider-tab-cobalt:
    backgroundColor: "{colors.divider-3}"
    textColor: "{colors.divider-3-ink}"
  divider-tab-plum:
    backgroundColor: "{colors.divider-4}"
    textColor: "{colors.divider-4-ink}"
  divider-tab-orange:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
  segmented-option:
    textColor: "{colors.muted}"
    typography: "{typography.small}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "40px"
  segmented-option-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
  select:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.small}"
    rounded: "{rounded.control}"
    padding: "0 34px 0 12px"
    height: "44px"
  log-row:
    rounded: "{rounded.row}"
    padding: "8px 6px 8px 8px"
  log-row-hover:
    backgroundColor: "{colors.surface}"
  sleeve:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.muted}"
    rounded: "{rounded.sleeve}"
  stand:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: "24px 28px 24px 24px"
  batch-group:
    backgroundColor: "{colors.surface-2}"
    rounded: "{rounded.row}"
    padding: "10px 14px"
---

# Design System: Listening room

## Overview

**Creative North Star: "The Record Shop Wall"**

Listening room is a record shop kept by one listener. Artwork leads every view: sleeves sit on a pale stone wall with a soft shelf shadow, the listening log is the just-played bin, and days, letters and labels are crate dividers you flip through. The shop has one sign painter (Archivo, wide and heavy for signage, normal width for the entries) and one price-sticker orange for whatever you can act on or whatever is current. The coloured card stock of the crate dividers is the only loud colour in the room, and it lives only on the divider tabs.

Density is a working shop, not a gallery: rows are tight, captions are short, figures are tabular, and every control is a familiar web control (tabs, segmented buttons, selects, buttons, menus). The world supplies material, type and one signature move; it never reinvents a control. Dark mode is the shop after hours: a vinyl-black ground, warm white ink, the same divider colours lifted so they still read as card stock.

The world refuses both the dark streaming dashboard and the spreadsheet log. It also replaced an earlier "Station Log" system (cool form paper, form green, square corners, condensed uppercase); none of that vocabulary carries forward.

**Key Characteristics:**

- Stone grey ground, white sleeve stock, warm near-black ink.
- One price-sticker orange for actions and current state; stamp red only for live, paused and error.
- Crate-divider tabs in ochre, teal, cobalt, plum and orange head every group.
- Archivo only: wide (115%) heavy signage headings, normal-width entries, tabular figures.
- Square sleeves with a 3px corner and a soft shelf shadow; real artwork only.
- What is playing gets a full screen of its own, in the cover's own colour. No drawn records, no spinning.

## Colors

A quiet stone-and-paper neutral set carrying one orange voice, one red stamp and a fixed box of divider card colours. Every colour is defined once as a `light-dark()` pair in `tokens.css`; the `-dark` keys above are the after-hours half of each pair.

### Primary

- **Price-Sticker Orange** (accent): links that act, the focus ring, selection, caret, the active sub-tab underline, count bars on rank lists and recording months, hover colour for icon buttons, and the fifth divider card. Lifted to a brighter orange after hours. Text on it uses **Accent Ink**.
- **Sticker Wash** (accent-soft): the hover fill inside row menus and soft selected surfaces. Never a large field.

### Secondary

- **Stamp Red** (stamp): the "Now playing" line under the stand title, the blinking lamp, and delayed-sync or error flags (12% wash). Nothing else.

### Tertiary

- **Crate Divider Card Stock** (divider-1 Ochre, divider-2 Teal, divider-3 Cobalt, divider-4 Plum, divider-5 = Price-Sticker Orange): saturated tab colours, each paired with its own ink token for legible text. They head day groups, letter groups and label groups, and colour the active letter in the A to Z jump.
- **Shelf Teal** (ok): confirmation text such as a scheduled reminder. Shares its hue with divider-2 but is a state colour, not a tab colour.

### Neutral

- **Shop Wall Stone** (bg): the page ground. Pale cool-warm grey, never cream.
- **Sleeve Stock** (surface): white card stock for the stand, hovered rows, buttons, fields, menus and dialogs.
- **Back Room** (surface-2): artwork placeholders, hover fills on tabs and segments, track backgrounds for count bars, the Apple batch group.
- **Warm Ink** (ink): text, the header rule, the active section tab and active segment fill.
- **Pencil** (muted): secondary text, captions, inactive tabs, credits.
- **Shelf Line** (line) and **Shelf Edge** (line-strong): row separators and the outline of buttons, selects and inputs.

### Named Rules

**The One Sticker Rule.** Price-sticker orange marks what you can act on or what is current. It is never a background field, never decoration, and never a second meaning.

**The Card Stock Rule.** Divider colours appear only on crate-divider tabs (and the A to Z jump that is built from them). Never on rows, badges, charts, buttons or backgrounds.

**The Stamp Rule.** Stamp red means live, paused, delayed or failed. If the thing is not one of those, it is not red.

## Typography

**Display Font:** Archivo Variable (with system-ui, sans-serif), width axis at 115%
**Body Font:** Archivo Variable (with system-ui, sans-serif), normal width
**Label/Mono Font:** none; figures use `tabular-nums` on the root

**Character:** One family doing two jobs, like a shop that paints its own signs. Wide, heavy cuts are the signage; the normal-width cut is the handwriting on the entries.

### Hierarchy

- **Display** (800, clamp(1.875rem, 3.4vw, 2.75rem), 1.05, -0.02em, wide): view headings, the "Just played" bin title, label and recording page titles. Drops to 1.625rem for the bin title on phones.
- **Headline** (800, clamp(1.5rem, 2.4vw, 2.125rem), 1.08, wide): the now-playing title only. Falls back to normal width and container-scaled size when the title is a long code string.
- **Title** (800, 1.25rem, 1.2, wide): block captions, rotation head, dialog heads, release headings, the brand.
- **Tab** (700, 1rem, 1, wide): section tabs; 0.75rem in the phone tab bar.
- **Divider** (750, 0.875rem, 1.2, +0.01em, wide): text on crate-divider tabs and letter-jump buttons.
- **Entry** (650, 1rem): track titles in log rows, album and rack captions.
- **Body** (400, 1rem, 1.5): prose and notes, max 70ch.
- **Small** (0.875rem): credits, meta, controls, captions.
- **Label** (650 to 700, 0.75rem): column captions, source marks.

### Named Rules

**The Signage Rule.** Wide (115%) heavy cuts are for headings, tabs and placeholder initials only. Entries, credits and prose stay at normal width.

**The Counted Figures Rule.** Every number is tabular. Counts are plays observed, never minutes.

## Layout

A single centred column, `min(100% - 2 * gutter, 1160px)`, with a fluid gutter of 16px to 32px. Views open with a 28px top margin and leave 88px at the foot.

The Listening home is a counter: the now-playing stand and the on-rotation rack sit side by side at 11fr to 10fr with a 40px gap; below it, after 44px, the just-played bin runs full width. At 1020px and below the counter stacks and the rack becomes a horizontal, scroll-snapped row of up to eight sleeves. At 650px and below the stand compacts (112px sleeve, 14px padding, album, open button and week strip hidden), the rack bleeds to the screen edge, and the bin starts in the first viewport.

Log rows are a four-column grid: 52px sleeve, flexible name, a right-aligned time column (min 5.5rem), and a 44px action. Rank lists add a 2.75rem lead column and a count column with a 5px bar; other lists write the count as text, never a bar. A list without a cover, time or count drops that column. Every tile grid is `auto-fill` at 168px minimum and two columns on phones.

The header is one sticky 68px row: wordmark, four plain section links, what is playing, utilities. At 650px it becomes a 56px top bar holding only what is playing and the utilities, and the section links move to a fixed 60px bottom bar that respects the safe-area inset.

Rhythm: 4px hairline gaps, 8px within a group, 14 to 16px between siblings, 28px between blocks, 44px between major regions.

## Elevation & Depth

Depth is physical and low. Sleeves, crates, rows and the stand sit on the wall with the shelf shadow: a 1px contact edge plus a soft drop that only falls below. Sleeves also carry a 1px inset edge so white artwork never melts into white stock. Lift is a response to hover (a sleeve rises 3px) and the shadow lengthens with it. Floating layers (row menu, about dialog) take a longer, softer drop.

### Shadow Vocabulary

- **Shelf** (`box-shadow: 0 1px 1px light-dark(#1c19151f, #0000008c), 0 6px 14px -6px var(--shadow)`): resting sleeves, crates, the stand, hovered log rows, label link chips.
- **Sleeve edge** (`box-shadow: inset 0 0 0 1px light-dark(#1c19151a, #ffffff1a)`): the inner rim on every sleeve.
- **Lifted** (`box-shadow: 0 1px 1px var(--sleeve-edge), 0 14px 24px -10px var(--shadow)`): hovered album tiles and crates.
- **Deck** (`box-shadow: 0 1px 2px var(--sleeve-edge), 0 18px 30px -14px var(--shadow)`): the large now-playing sleeve.
- **Menu** (`box-shadow: 0 16px 32px -10px var(--shadow)`): row action menu.
- **Dialog** (`box-shadow: 0 24px 48px -12px var(--shadow)`): about dialog.

### Named Rules

**The Shelf Rule.** Shadows describe objects sitting on a shelf. They fall down, never sideways, never glow, and never sit on flat text containers.

## Shapes

Small, honest corners graded by object. Sleeves are nearly square (3px) because records are square; crates 4px; controls 6px; hovered rows and group boxes 8px; menus 10px; dialogs 12px; the stand card 14px (12px on phones). Tabs round only their top corners (10px 10px 0 0; letter-jump 8px 8px 0 0) and always sit on a rule: the 2px ink rule under the letter jump, or the 2px tone rule under a divider.

## Components

Build pages from these parts. A new page should need no new heading, tile, row or link styles; `src/design-system.test.ts` fails when one is drawn outside its owner.

| Part | Owner | Use it for |
|---|---|---|
| `PageHeader` | `PageHeader.ts` | Every page title. With `art`, the large sleeve layout for artist, album, recording, label and name-match pages |
| `Section` | `PageSection.ts` | Every titled block: a divider tab, its count or caveat on the rule, then content |
| `CoverTile`, `TileGrid` | `CoverTile.ts` | Anything shown as a cover: albums, labels, playlists, On rotation |
| `LogRow` | `LogRow.ts` | Anything shown as a song. `bare` drops the cover, for lists that share one |
| `Notice`, `StatusNotice`, `ShowMore` | `Notice.ts` | Loading, empty, failed and paging states |
| `count`, `meta` | `counts.ts` | Counts with the right plural, joined with middle dots |

### Page Header

Sleeve on the left (160 to 280px, 112px on phones), wide display title, then artist, release, counts, one quiet caveat and actions. One release or recording shows its sleeve alone; an artist, label or name shows **more sleeves** behind it. Hover fans them out slightly.

### Section Colours

Outside the day and letter groups, a divider colour says what the block holds: ochre plays, teal albums and editions, cobalt people, plum playlists, orange saved songs.

### Music Links

Titles (song, album tile, release heading) are bold with no underline until hover. Artist and album names inside a credit keep a faint underline. Both come from one rule in `ui.css` that matches the link target, so a new link needs no class.

### Buttons

- **Shape:** gently rounded (6px), 44px tall, 18px side padding.
- **Default:** sleeve stock fill, 1px shelf-edge outline, small text at 650.
- **Hover / Focus:** outline darkens to ink; text stays ink. Focus is a 2px orange outline at 3px offset. Press nudges down 1px. Disabled at 50% opacity.
- **Icon buttons:** 44px square, muted icon (20px, 1.8 stroke), orange on hover.

### Section Tabs

- **Style:** plain 600 body text the full height of the header.
- **States:** muted at rest, ink on hover; the current section is ink with a 2px orange underline sitting on the header's edge. Never a filled tab.
- **Sub-tabs:** one row under the sections, inside the same sticky header. Small 650 text in 36px pills; the current one is ink on back-room fill. The row is absent, not empty, when a section has no sub-views.
- **Mobile:** a fixed bottom bar with icon above caption; the current one has a bold ink caption and a heavier orange icon.

### Crate-Divider Tabs (signature)

A coloured card tab (30px min height, 4px 14px 3px padding, top corners 10px, wide 750 small text) on a 2px rule of the same colour, with muted supporting text beside it on the rule. Tones rotate ochre, teal, cobalt, plum, orange. They head day groups in the bin ("Today"), letter groups in the label directory, and recording-page groups. The A to Z letter jump is a row of back-room tabs on an ink rule that grow from 34px to 40px on hover and 44px when pressed, taking their tone colour.

### Log Row

Grid of sleeve (52px, 3px corner, shelf shadow), name (title at 650 linking to its recording page; credit line of artist and release in muted small), time (right-aligned, 600, with a caption-size source mark under it) and a 44px "more" menu. Rows are separated by a 1px shelf line inset from the edges; on hover or focus the separator disappears and the row lifts onto sleeve stock with the shelf shadow and an 8px corner, and the artwork scales 1.04. Apple Music rows show "seen HH:MM" in muted with a dotted underline and a title explaining the first-seen window; they never show a play time.

### Apple Batch Group

When Apple Music songs arrive together, a back-room box (8px corner, 10px 14px padding) states what the group is in small 750 text with a caption beneath, and the rows that follow join it: square inner corners, a 55% back-room wash, 14px left inset, and the last row closing the box with 8px bottom corners. No separators inside the group.

### Now-Playing Stand

A sleeve-stock card (14px corner, shelf shadow) holding the large sleeve and the notes. The sleeve opens the full screen. The notes carry the headline title (with a blinking stamp-red lamp while live), artist at title size, release in muted, a secondary "Open in" button, a status line ("Now playing on Bandcamp", stamp red while playing), and a sync line that flags delay in a red wash beside the refresh button. A week strip runs under both columns.

### Cover Tiles

Sleeve, title, credit, then muted counts; charts add the rank in ink. The title link covers the sleeve, so the whole cover is clickable with one tab stop. Hover lifts the sleeve 3px. On rotation uses the `rack` layout: four across, one line per caption, and a scroll-snapped row on narrow screens. Every cover goes through `Cover` with a slot (`nav`, `row`, `rack`, `tile`, `behind`, `header`, `screen`) that tells the browser its real size, so it fetches a small WebP. Only `header` and `screen` load ahead of the rest.

### Release Wall

A label page is a wall of small covers (`thumbs` layout, 132px minimum, three across on phones), never a stack of open track lists. Picking a cover opens one panel under its row: large sleeve, title, credit, links and songs. The sleeve grows from tile to panel with a view transition, and the open release lives in the URL, so back closes it and a link can point at it. Only one release is open at a time.

### Remember These

Home offers eight albums the owner once played often and has left alone for six months, as one `rack` row between On rotation and the log. "Show others" in the divider swaps the row in place. The choice changes daily. "See all" opens the Remember page under Charts: today's picks first, then every forgotten album by the year it was last played, each year with its own link. Its space is held while it loads so the log never moves, and the whole section disappears when there is nothing to suggest.

### Label Crates

Each label is a crate: a square (4px corner, shelf shadow) filled with a cover mosaic of its real release artwork, one, two (side by side), three (one large left, two stacked right) or four (2x2), or a wide initial letter in muted when no artwork exists. Name in 650 below, counts in muted small. Hover lifts the crate 3px. Sourced external links are small sleeve-stock chips with the shelf shadow; the source citation is an underlined muted link.

### Segmented Controls

Period and month choices: 40px options, 6px corners, muted small text; back-room fill on hover; the selected option is a solid ink segment with sleeve-stock text. Overflow scrolls sideways with the select pinned at the left.

### Inputs / Fields

- **Style:** sleeve-stock fill, 1px shelf-edge outline, 6px corners, 44px tall, small 600 text, muted placeholder.
- **Selects:** native select with `appearance: none`, 34px right padding and a 16px stroked chevron (warm grey) drawn as an inline SVG background at right 10px.
- **Focus:** the global 2px orange outline at 3px offset.

### What's Playing in the Header

A 44px sleeve, the title on one line and the artist on one line, both cut with an ellipsis, at most 240px wide. A stamp-red lamp marks a live song; otherwise the second line starts with "Last played" or "Paused". The whole thing is one link to the full screen. No pill, no provider name.

### Owner Playback

Only the owner sees these, after turning them on in About. Visitors get the page exactly as it was, with no gap held open.

- **Header:** previous, play or pause, next, as three 44px icon buttons (36px wide on phones) beside the now-playing link, never inside it. Their space is held from the first paint, and they stay dimmed until Spotify answers. At 900px and below the wordmark gives way to them.
- **Song rows:** a small play badge centred on the cover, inside a 44px target. It appears on hover or focus, and always on touch. A `bare` list has no cover, so it gains a 44px play column. Only songs with a Spotify track link get one; no other service is matched by guesswork.
- **Messages:** a failed action says why in a small card under the header, with a link to the device picker. It covers content and never pushes it.

### Full Screen

`#/now` replaces the whole page. The ground is the cover's main colour, sampled in `cover-tone.ts` and nudged until black or white text reaches 5.5:1. The sleeve fills the height, the title is set as large as its longest word allows (96px at most), then artist, release and one "Open in" button, all in the same ink. Close or Escape goes back to where you were. Narrow and portrait screens stack it.

### Motion

Every state change uses one curve and one speed: 160ms on an expo ease-out (`cubic-bezier(0.16, 1, 0.3, 1)`) for colour, background, border, shadow and transform. Views arrive over 320ms (fade from 0 and rise 6px). The full screen changes colour over 600ms. The lamp pulses at 1.6s and loading sleeves breathe at 1.4s. Under `prefers-reduced-motion: reduce` every transition and animation is clamped to 1ms and a single iteration, so nothing loops.

## Do's and Don'ts

### Do:

- **Do** count recorded plays, never minutes; a known zero is written as 0 and an unknown time says "No time".
- **Do** show Apple Music songs as "seen" at their first-seen time, or as a grouped batch, with the reason in the title text.
- **Do** keep every caveat beside the value or block it qualifies.
- **Do** keep recording-page month counts in UTC months and say so.
- **Do** link every title to its recording page; keep provider links secondary and marked external.
- **Do** use real artwork only; when a cover is missing, show the back-room square with a wide initial.
- **Do** keep tap targets at 44px and the 2px orange focus outline visible.
- **Do** head every group with a crate-divider tab sitting on its own coloured rule.
- **Do** use the shelf shadow for objects (sleeves, crates, the stand, a hovered row) and nothing else.
- **Do** keep wide 115% cuts for headings and tabs, normal width for entries.

### Don't:

- **Don't** fabricate listening, artwork, historical coverage or library completeness.
- **Don't** give Apple Music songs a play time, or read their missing times as zero plays.
- **Don't** convert UTC month counts into local months.
- **Don't** draw records, discs or turntables, or spin anything except a refresh icon that is working.
- **Don't** put a kicker or eyebrow line above a heading.
- **Don't** add a coloured side bar or left border to a rounded box.
- **Don't** write raw radius, spacing, font-size or colour values outside `src/tokens.css`. Use `--radius-*`, `--space-*` (a 4px scale named by multiples), `--t-*` and the colour tokens, and add a step to `tokens.css` when the scale lacks one. `tokens.css` holds only custom properties; base rules live in `base.css`. The oxlint rules `design-tokens/stylesheet-uses-tokens` and `design-tokens/inline-style-uses-tokens` (in `tools/oxlint/design-tokens`) enforce this on every imported stylesheet and inline style.
- **Don't** use divider colours anywhere except crate-divider tabs.
- **Don't** use a cream or beige ground; the wall is stone grey.
- **Don't** use stamp red for anything except live, paused, delayed or error.
- **Don't** colour rows by provider; the source is a text mark under the time.
- **Don't** bring back the Station Log vocabulary: form green, square 0px corners, condensed uppercase headings.
