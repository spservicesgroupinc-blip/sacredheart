# Design: Sacred Heart Apartments, "Building"

The locked system, chosen by the owner on December 28, 2026. All screens share it. Never deal a theme for this project.

**When rules disagree:** the owner's words, then the owner's UI rules, then this file, then Hallmark.

## The idea
Three jobs for each person, one main button per screen.
- Tenants: Home (what you owe, Pay rent), Report an issue, Alerts. The unit number sits on a black plate, like the one by the door.
- Landlord: Rent, Repairs, Units. Rows are grouped by building under its real name and address.
Reserve burnt orange for amounts owed, and a narrow orange edge for the current menu item. Red is for danger only.

## No icons
The owner asked for none. Every control is labeled with words. Do not add an icon library, emoji, arrows or status dots.

## Tokens
`src/index.css` is the source of truth. Every color has a light and a dark value.
- `canvas` warm grey page, `surface` near-white blocks, `neutral` secondary buttons, `hairline`, `control` field edges.
- `primary` black buttons (white in dark mode). `brand` orange, always with `on-brand` text.
- `ink` the menu and the black panel, with `on-ink` and `on-ink-muted` text. Same in both modes.
- `danger` errors only. `emergency` solid red panels for danger to people, the same in light and dark. `paper` colors are for the printable notice only.

## Type
- Use locally bundled Public Sans with tabular figures for amounts. Body 16px, labels 14–15px.
- Use Georgia for the Sacred Heart name with Apartments on the next line. Use SH for the install tile.

## Shape
- Corners 4px, sheets 6px. Flat: no shadows, no outlined buttons. Separate rows with thin rules.

## Shell
- From 768px wide: black side menu, words only. Below that: black top bar and three word tabs at the bottom.

## Shared pieces
`src/components/ui`: `Page`, `Door`, `buttonClass`, `Pick`, `Badge`, `Sheet`.

## Report conversations
The conversation inside a report follows iPhone Messages, at the owner's request (December 28, 2026). It is the one place with round shapes.
- `src/chat.css`: 20px bubbles, black for the renter and `neutral` for the assistant, a tight corner on the last of a run.
- Three moving dots mean a reply is coming. They are the only symbol in the app.
- A sent message appears at once. Times show only after a 15 minute pause. Failures appear under the message.
- The conversation scrolls and the page does not. On phones the top and tab bars leave while the keyboard is open.

## Words
Plain and short: "You owe $700.00", "Record a payment", "Mark fixed". Say only what the app really did.

## Motion
Sheets enter in 500ms and leave in 300ms. Reduced motion gets a fade.

## Hidden screens
`src/lib/features.ts` lists what is switched off. Do not add a menu item, link or button for anything that is off.
