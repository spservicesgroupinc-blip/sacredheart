# Design: Sacred Heart Apartments, "Building"

The locked system, chosen by the owner on December 28, 2026. All screens share it. Never deal a theme for this project.

**When rules disagree:** the owner's words, then the owner's UI rules, then this file, then Hallmark.

## The idea
Group units by building in an aligned rent roll. Selecting a row opens its detail sheet. On phones keep the unit, tenant and balance visible.
Reserve burnt orange for amounts owed, and a narrow orange edge for the current navigation item.

## No icons
The owner asked for none. Every control is labeled with words. Do not add an icon library, emoji, arrows or status dots.

## Tokens
`src/index.css` is the source of truth. Every color has a light and a dark value.
- `canvas` warm grey page, `surface` near-white blocks, `neutral` secondary buttons, `hairline`, `control` field edges.
- `primary` black buttons (white in dark mode). `brand` orange, always with `on-brand` text.
- `ink` the menu and the black panel, with `on-ink` and `on-ink-muted` text. Same in both modes.
- `danger` errors and emergencies only. `paper` colors are for the printable notice only.

## Type
- Use locally bundled Public Sans with tabular figures for amounts. Body 16px, labels 14–15px.
- Use Georgia for the Sacred Heart name with Apartments on the next line. Use SH for the install tile.

## Shape
- Corners 4px, sheets 6px. Flat: no shadows, no outlined buttons. Separate rows with thin rules.

## Shell
- From 768px wide: black side menu, words only. Below that: black top bar and four word tabs at the bottom for owners and three for renters.

## Shared pieces
`src/components/ui`: `Page`, `Door`, `buttonClass`, `Pick`, `Badge`, `Sheet`.

## Words
Plain and short: "Two units owe $2,625", "Write notice", "Log payment". Say only what the app really did.

## Motion
Sheets enter in 500ms and leave in 300ms. Reduced motion gets a fade.
