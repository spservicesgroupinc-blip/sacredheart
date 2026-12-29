# Design: Sacred Heart Apartments, "Operations"

The locked system, chosen by the owner on December 28, 2026. It replaces the earlier orange-and-black "Building" system, which the owner rejected as boxy and cheap. The approved mockup is `design-options/option-2.html`; the look follows the owner's own references (CompanyCam, Jobber). All screens share this system. Never deal a theme for this project.

**When rules disagree:** the owner's words, then the owner's UI rules, then this file, then Hallmark.

## The idea
One cobalt primary per screen. State is a chip, money lives in tables, the month is the rent roll.
- Owner: Rent, Repairs, Units, grouped in the menu as Money, Work and Properties. Ledger, Contractors and Records appear only when their features are on.
- Tenants: Home, Report an issue, Alerts, plus Messages and Forms when on. The tenant side wears the same system with the same tokens.
- The navy rail never takes body ink: its text is always `on-ink` / `on-ink-muted`.

## Tokens
`src/index.css` is the source of truth. Token names are stable across the redesign; the values changed.
- `canvas` cool grey page, `surface` white panel, `neutral` wells and quiet fills, `hairline` table and panel rules, `control`/`edge` field and outlined-button borders.
- `primary` is the cobalt action (#165DE6) with white text. Use sky blue (#69C2FF) for highlighted controls on navy (#102746). Use `accent` for blue text.
- `ink` is the navy rail and dark panels, with `on-ink` and `on-ink-muted` text; `side`, `side-2`, `on-side`, `on-side-2` are aliases for the rail.
- `danger` is for overdue amounts and destructive acts only. `emergency` is the solid red panel for danger to people, the same in light and dark. `warning` amber, `success` blue. `paper` colors remain for the printed notice only.
- PWA `theme_color` is the navy, `background_color` the canvas.

## Type
- Inter everywhere; Manrope for the wordmark, page titles, section heads and unit numbers. Locally bundled variable fonts, no font CDNs.
- Body 16px. Labels, chips, table heads and meta 12 to 15px, sentence case, never uppercase, never letter-spaced.
- Scale: display 22, title 20, section 17, copy 16, label 15, meta 14. Money always `tabular-nums`.

## Shape
- Controls 6px, cards and sheets 8px, chips full round. One radius per nesting level, concentric.
- Panels are white with a 1px `rule` border. No drop shadows except floating menus (search results, the bell list, toasts).
- Rows separate with thin rules, never boxes in boxes.

## Chips
State is a chip, never a bare colored word: Paid (blue wash), Partial (amber wash), Overdue (red wash), Emergency (solid red, white text), In progress and Approved (blue wash), everything else neutral grey. Chip text passes 4.5:1 on its wash.

## Shell
- From 768px: the navy side menu, grouped Money / Work / Properties, small stroke icons, badge counts, and at the foot the account line, the demo note, and Tenant view.
- Top bar, sticky: search over tenants, units and tickets; a notifications bell with a count badge; and the single cobalt Record a payment. The top bar is owner furniture; tenants keep the simple bar.
- Below 768px: navy top bar (wordmark, view switch, dark toggle) and the bottom tab bar; the current tab has a sky blue indicator.
- Icons: small stroke SVGs in the rail, bell and tab bar only, `aria-hidden`, never as a substitute for a word label. No emoji, no status dots, no arrows glued to text.

## Shared pieces
`src/components/ui`: `Page`, `Door`, `buttonClass` (primary cobalt filled, secondary outlined, danger soft red, ghost link), `Pick`, `Badge` (chip tones), `Sheet`. Chip classes live in `index.css`.

## Report conversations
The conversation inside a report follows iPhone Messages, at the owner's request (December 28, 2026). It is the one place with round shapes.
- `src/chat.css`: 20px bubbles, navy-black for the renter and `neutral` for the assistant, a tight corner on the last of a run.
- Three moving dots mean a reply is coming. They are the only symbol in the app.
- A sent message appears at once. Times show only after a 15 minute pause. Failures appear under the message.
- The conversation scrolls and the page does not. On phones the top and tab bars leave while the keyboard is open.

## Words
Plain and short: "You owe $700.00", "Record a payment", "Mark fixed". Say only what the app really did. Curly apostrophes.

## Motion
Sheets enter in 500ms and leave in 300ms. Hover and focus answer at once; focus rings never fade. Reduced motion gets fades, no movement.

## Hidden screens
`src/lib/features.ts` lists what is switched off. Do not add a menu item, link or button for anything that is off.

## Verification
Before shipping any screen: `npm run lint`, `npm test`, `npm run build`, then look at it at 1440px and 390px, in dark mode, and with the keyboard only.
