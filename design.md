# Design: Keystone PM, "Building"

The locked system, chosen by the owner on December 28, 2026. All screens share it. Never deal a theme for this project.

**When rules disagree:** the owner's words, then the owner's UI rules, then this file, then Hallmark.

## The idea
Units look like doors: big condensed numbers on flat blocks, grouped by building.
**Orange means one thing: rent is owed.** The only other orange is the current page in the menu and the main button inside a black panel. Never use it to decorate.

## No icons
The owner asked for none. Every control is labeled with words. Do not add an icon library, emoji, arrows or status dots.

## Tokens
`src/index.css` is the source of truth. Every color has a light and a dark value.
- `canvas` warm grey page, `surface` near-white blocks, `neutral` secondary buttons, `hairline`, `control` field edges.
- `primary` black buttons (white in dark mode). `brand` orange, always with `on-brand` text.
- `ink` the menu and the black panel, with `on-ink` and `on-ink-muted` text. Same in both modes.
- `danger` errors and emergencies only. `paper` colors are for the printable notice only.

## Type
- Barlow Condensed 600 for headings, the menu, unit numbers and large amounts.
- Barlow for everything else. Body 17px, never under 14px.

## Shape
- Corners 4px, sheets 6px. Flat: no shadows, no outlined buttons. Blocks sit 6px apart.

## Shell
- From 768px wide: black side menu, words only. Below that: black top bar and four word tabs at the bottom.

## Shared pieces
`src/components/ui`: `Page`, `Door`, `buttonClass`, `Pick`, `Badge`, `Sheet`.

## Words
Plain and short: "Two units owe $2,625", "Write notice", "Log payment". Say only what the app really did.

## Motion
Sheets enter in 500ms and leave in 300ms. Reduced motion gets a fade.
