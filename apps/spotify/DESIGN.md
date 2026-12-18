---
name: Listening room
description: A warm, charcoal listening journal with editorial headings and precise music data.
colors:
  background: "#171614"
  ink: "#fff8ec"
  muted: "#b9b3a9"
  line: "#3b3934"
  accent: "#ffab67"
  synced: "#b9cea4"
  rank-bar: "#ffab6710"
  field: "#211e1a"
  collection-selected: "#373028"
  chip-selected: "#493223"
  chip-ink: "#ffe3c5"
  action-ink: "#211408"
typography:
  display:
    fontFamily: '"Fraunces Variable", Georgia, serif'
    fontSize: "clamp(48px, 5.6vw, 88px)"
    fontWeight: 550
    lineHeight: 1
    letterSpacing: "-0.04em"
  headline:
    fontFamily: '"Fraunces Variable", Georgia, serif'
    fontSize: "clamp(2rem, 3.2vw, 3rem)"
    fontWeight: 500
    lineHeight: 1.12
    letterSpacing: "-0.035em"
  title:
    fontFamily: '"Fraunces Variable", Georgia, serif'
    fontSize: "25px"
    fontWeight: 500
    letterSpacing: "-0.025em"
  body:
    fontFamily: '"DM Sans Variable", sans-serif'
    fontSize: "16px"
    fontWeight: 400
  label:
    fontFamily: '"DM Sans Variable", sans-serif'
    fontSize: "14px"
  detail:
    fontFamily: '"DM Sans Variable", sans-serif'
    fontSize: "12px"
rounded:
  sleeve: "3px"
  listening-action: "4px"
  period: "6px"
  mark: "9px"
  archive-search: "24px"
  pill: "40px"
spacing:
  compact: "4px"
  small: "8px"
  row-gap: "12px"
  control: "16px"
  medium: "20px"
  section: "24px"
  large: "32px"
  major: "48px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.action-ink}"
    rounded: "{rounded.pill}"
    height: "46px"
    padding: "0 6px"
  button-primary-hover:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.action-ink}"
  button-listening:
    rounded: "{rounded.listening-action}"
    padding: "12px 20px"
  period-selected:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.background}"
    rounded: "{rounded.sleeve}"
    padding: "10px 16px"
  playlist-search:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "46px"
    padding: "0 20px"
  filter-chip:
    rounded: "{rounded.pill}"
    padding: "8px 14px"
  filter-chip-selected:
    backgroundColor: "{colors.chip-selected}"
    textColor: "{colors.chip-ink}"
  ranking-row:
    typography: "{typography.label}"
    padding: "12px 8px"
---

# Design System: Listening room

## Overview

**Creative North Star: "Listening room"**

The existing system pairs a warm charcoal canvas with cream text, orange selection accents and editorial serif headings. DM Sans carries music metadata, counts and controls. This is a record of the implemented visual identity, not a new direction.

The listening journal is flat and row-led. The preserved playlist and archive surfaces add square artwork, pill controls and a record-sleeve presentation. Artwork belongs to actual music content; observations must not imply fabricated history, minutes or completeness.

**Key Characteristics:**

- Warm dark surfaces with restrained orange emphasis.
- Fraunces headings paired with DM Sans data.
- Divided listening rows and proportional ranking bars.
- Compact controls with explicit selected and loading states.

Sources: `src/style.css`, `src/listening.css`, `src/icons.css`, `src/Playback.ts`, `src/ListeningDashboard.ts` and `src/App.ts`. Visual evidence: repository-root `.cache/music-listening-desktop.png`, `.cache/music-listening-mobile.png` and `.cache/music-listening-mobile-charts.png`. The frontmatter records reused values; the sidecar extends it with previews, motion and responsive metadata.

Sidecar tonal ramps are synthesized OKLCH panel aids, not implemented palettes or replacement tokens. The translucent ranking fill's ramp illustrates its underlying hue without reproducing its alpha. Preview content is illustrative, not listening evidence.

## Colors

### Primary

Warm orange (`accent`) marks selected periods, active navigation underlines, focus outlines, playing-state icons and primary actions. `action-ink` is the darker foreground for the playlist primary action.

### Secondary

Soft sage (`synced`) identifies a recent successful collection. Keep the accompanying status text: color alone does not convey health.

### Neutral

`background` is the page canvas, `ink` the primary reading color, `muted` the metadata color and `line` the row divider and control border. `field` darkens playlist search. `collection-selected` backs the collection switch; selected filter chips use `chip-selected` and `chip-ink`.

The translucent `rank-bar` is the actual ranking fill, not a separate opaque brown. It sits behind readable labels on the page canvas.

**The Evidence Rule.** Bars encode observed play counts; do not substitute minutes or invent activity.

## Typography

Both heading and body families use variable fonts with the frontmatter fallbacks. Fraunces supplies character, while DM Sans keeps dense metadata legible. Root numerals are tabular.

- **Display:** large archive and broadcast titles; the mobile base heading becomes `clamp(37px, 9vw, 55px)`. Long broadcast titles have a smaller three-line variant.
- **Headline:** the listening headline, balanced and limited to 20ch.
- **Title:** listening section headings. The brand uses a distinct 600 weight, 25px size and -0.04em tracking.
- **Body:** normal text and recent-play titles; recent and ranking titles use weight 500.
- **Label / detail:** controls and ranking rows use the label size; timestamps, counts and album detail use the detail size. Health and footnotes use 13px.

No single body line-height is declared globally. Listening summaries and footnotes use 1.7; notices and playlist prose use 1.6. Summary width is 72ch, footnotes 75ch and playlist prose 65ch. Preserve these differences rather than imposing an invented type scale.

## Layout

The shared centered width is `min(88vw, 1280px)`, changing to `91vw` at 780px. The desktop header is 78px tall, with brand, navigation and playback on one row. Playback uses a 40px artwork/control grid with a flexible track column.

The listening main has 48px top and 64px bottom margins. Its heading and period group share a row. Health follows after 32px; the summary precedes a top divider. Recent plays and charts use a 1.5:1 grid, with `clamp(32px, 5vw, 72px)` between columns. Recent rows have 18px vertical padding; ranking rows align position, label and count in `22px minmax(0, 1fr) 34px`.

At 900px, the header wraps, playback occupies a full row and the listening heading stacks above its period control. At 650px, main top spacing becomes 28px and a Recent plays / Charts switch shows one section at a time. Timestamps may wrap within 82px; titles and credits can break anywhere rather than forcing overflow.

The preserved record shelf has six columns, four at 1130px and two at 780px; public playlist picks use three columns at the intermediate breakpoint. Archive sorting changes at 940px. At 360px the legacy header and controls tighten, while the later 650px listening stylesheet keeps the brand at 22px.

## Elevation & Depth

Listening is flat: dividers and faint proportional fills establish hierarchy without card shadows. Depth belongs to the preserved broadcast record presentation, not every content group.

The featured sleeve and disc share `0 14px 28px #100d0966, 0 3px 6px #100d0933`. The broadcast backdrop uses blurred artwork (`blur(70px) saturate(180%)`, opacity 0.55) under a dark directional gradient. These are content-backed treatments, not generic dashboard decoration.

## Shapes

Square covers have lightly softened sleeve corners. Listening actions are modest rectangles; period groups wrap slightly smaller selected segments. Playlist filters, search and primary actions retain their pill silhouette. The existing brand mark has its own radius. Do not collapse these distinct shapes into one universal radius.

One-pixel dividers structure the lists. Active navigation has a 2px underline; selected archive sleeves have a 2px accent outline with a 3px offset. The global keyboard focus outline is 2px accent with a 4px offset.

## Components

### Navigation and period controls

Navigation is a plain text button row, muted at rest and cream with an orange underline when pressed. The mobile listening-view switch repeats this language. Period buttons sit inside a bordered group; the selected period is orange with dark text. Both use `aria-pressed`, not visual-only state. Navigation, view switches and period buttons have a 44px minimum height.

### Buttons

Load-earlier and retry actions use a divider-colored outline and the listening-action radius. Disabled listening actions have opacity 0.6 and a default cursor. The preserved playlist primary action is orange and pill-shaped, switching to cream on hover. Archive action and pager disabled states instead use opacity 0.45. Do not normalize these values while documenting them.

Global links and buttons turn orange on hover unless a more specific rule overrides it. Keyboard focus uses the shared visible outline. Playback refresh has a labeled icon, disables while checking and remains a 40px-wide control; its mobile button height is 30px.

### Search and filter chips

Playlist search is a filled, bordered pill with muted placeholder text. Archive search uses an outlined wrapper, a 42px height and an accent border on focus within. Filter chips have a 42px minimum height, label and muted count; selection changes border, background and text together. Collection-switch selection uses the softer collection-selected surface.

### Artwork and playlist containers

Playlist entries are unboxed covers with text beneath, not raised cards. Covers remain square and crop artwork with `object-fit: cover`. The incumbent fallback is a repeating radial sleeve pattern. The brand uses the existing SVG mark; this documentation adds no assets.

### Recent plays and ranking rows

Recent plays are semantic ordered lists with title, artist credit, album and a machine-readable time. Rankings are ordered lists with visible counts labeled as plays. Position numerals and proportional bars are hidden from assistive technology; the count remains available. Bar width is the entry's plays divided by the first entry's plays, with a denominator floor of one.

### Playback, status and feedback

Playback distinguishes checking, playing, paused, idle and unavailable states with text and icons. Track links and refresh controls have accessible labels. Collection and initial loading messages use `role="status"`; failures use `role="alert"` with a retry action. Failed updates can retain the last loaded results, explicitly labeled as such. Empty periods invite a wider window; exhausted pagination shows an end message. Coverage warnings use orange text in the explanatory footer.

Artwork hover motion is enabled only with `prefers-reduced-motion: no-preference`: a 0.45s `cubic-bezier(0.2, 0.75, 0.15, 1)` transition scales shelf images to 1.06 and moves/rotates the featured disc. Archive selection scrolling also respects reduced motion. No listening-row entrance animation or refresh spinner is defined.

## Do's and Don'ts

### Do:

- **Do** preserve warm dark surfaces, serif headings and sans-serif metadata.
- **Do** retain visible focus, textual status and semantic pressed states.
- **Do** use real observed plays and preserve coverage explanations.
- **Do** keep the listening rows flat and playlist artwork square.

### Don't:

- **Don't** invent artwork, lifetime coverage or listening-minute metrics.
- **Don't** turn ranking bars into decorative or unrelated values.
- **Don't** replace the distinct listening rectangles and playlist pills with one shape.
- **Don't** add artwork motion outside the existing reduced-motion opt-in.
