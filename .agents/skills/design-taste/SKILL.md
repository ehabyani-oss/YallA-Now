---
name: design-taste
description: House design taste for YallA Now. Use before building or restyling any UI — pages, components, screens, emails, landing pages — or when choosing colors, type, spacing, motion or copy.
---

# YallA Now design taste

The goal: an interface that feels calm, fast and deliberate. Every element earns its place. When in doubt, remove it.

## Principles
1. **Content first.** Layout serves the task. No decoration that doesn't carry meaning.
2. **One idea per screen.** One primary action per view, visually dominant. Everything else is secondary or tertiary.
3. **Restraint beats novelty.** Fewer colors, fewer sizes, fewer effects. Consistency is the style.
4. **Bilingual by default.** Support Arabic (RTL) and English (LTR) from the start. Use logical CSS properties (`margin-inline-start`, `padding-block`, `inset-inline-end`), never `left`/`right` for layout. Mirror directional icons in RTL.

## Typography
- Two families at most: one UI sans that supports Arabic and Latin (e.g. IBM Plex Sans Arabic + IBM Plex Sans, or Noto Sans Arabic + Inter). No third display font.
- Type scale (rem): 0.75 · 0.875 · 1 · 1.125 · 1.25 · 1.5 · 2 · 2.5. Don't invent sizes in between.
- Body 1rem, line-height 1.5 (1.7 for Arabic body text). Headings line-height 1.2, weight 600–700. Never use weights below 400.
- Line length 60–75 characters for reading text.
- Sentence case for headings, buttons and labels. No ALL CAPS except tiny eyebrow labels.

## Color
- Neutral-first: ~90% of any screen is neutrals. One brand accent, used for the primary action, focus, and links only.
- Define colors as tokens (CSS variables), never raw hex in components:
  `--bg`, `--surface`, `--surface-raised`, `--border`, `--text`, `--text-muted`, `--accent`, `--accent-contrast`, `--success`, `--warning`, `--danger`.
- Every token has a light and a dark value. Ship both.
- Text contrast ≥ 4.5:1 (WCAG AA), large text and UI borders ≥ 3:1. Check it; don't eyeball it.
- Status colors only mean status. Never use red or green as decoration.
- No gradients on text, no rainbow palettes, no neon glows.

## Spacing and layout
- 4px base grid. Allowed steps: 4, 8, 12, 16, 24, 32, 48, 64, 96.
- Generous whitespace between sections (48–96px), tight within groups (8–16px). Proximity shows grouping; prefer it over borders and boxes.
- Mobile first. Breakpoints: 640, 768, 1024, 1280. Content max-width ~1200px; text columns ~680px.
- Align to a clear grid. Ragged edges are a bug.

## Components
- Radius: one scale, 6px (inputs, buttons), 12px (cards, dialogs), full (pills, avatars). Don't mix others.
- Elevation: at most two shadow levels, soft and low-opacity. Prefer a 1px border over a shadow.
- Buttons: primary (filled accent), secondary (outline or subtle fill), ghost (text). One primary per view. Min height 40px, touch targets ≥ 44px on mobile.
- Inputs: visible label above the field (never placeholder-only), helper text below, inline error in `--danger` with a message saying how to fix it.
- Icons: one icon set (e.g. Lucide), one stroke width, 16/20/24px. Icons support text; they don't replace it, except universally known ones.
- Every interactive element has hover, active, focus-visible, disabled and loading states. Focus rings are visible (2px `--accent`, offset 2px). Never remove outlines without a replacement.
- Design empty, loading (skeletons, not spinners, for content), and error states for every view — not just the happy path.

## Motion
- Purposeful only: show cause and effect, or continuity. Never decorative loops.
- 150–250ms, `ease-out` for entering, `ease-in` for leaving. Animate `transform` and `opacity` only.
- Respect `prefers-reduced-motion`: cut to opacity or no animation.

## Imagery
- Real photos or simple flat illustration in one consistent style. No stock-photo clichés, no mixed illustration styles.
- Always set `alt` text; decorative images get `alt=""`.
- Fix aspect ratios to avoid layout shift.

## Copy
- Short, plain, friendly, direct. Say what happens: "Save changes", not "Submit"; "Delete trip", not "OK".
- Errors say what went wrong and what to do next. No blame, no jargon, no error codes alone.
- Same word for the same thing everywhere.

## Avoid
- Glassmorphism, heavy blur, drop shadows on everything, gradient-heavy hero sections.
- Emoji as UI icons.
- Centered body paragraphs longer than two lines.
- More than three font sizes on one card.
- Modals for things that could be inline. Toasts for errors the user must act on.
- Carousels hiding key content.

## Before you finish
Check the work against this list:
- [ ] Uses tokens only (no stray hex, px sizes off the scale, or new radii)
- [ ] Works in light and dark mode
- [ ] Works in RTL (Arabic) and LTR (English)
- [ ] Contrast passes AA; focus is visible; keyboard works end to end
- [ ] Empty, loading and error states exist
- [ ] Looks right at 375px, 768px and 1280px wide
- [ ] One clear primary action per view
