# Design: Keystone PM

The locked system. Every Hallmark run reads this first, and all screens share it. Never deal a theme for this project.

**When rules disagree:** the owner's words, then the owner's UI rules, then this file, then Hallmark. Hallmark's Floor still applies wherever those are silent.

## System
- Genre: modern-minimal. Shape: app screen (`--scope app`).
- Theme: custom, orange and black, from the logo the owner supplied.
- Marketing or landing pages use the same colors and type, with Hallmark's page rules.

## Tokens
`src/index.css` is the source of truth. The roles:
- `brand` `#FF6600`: fills only, always with `on-brand` `#141414` text. Never white text on orange.
- `accent` `#B04108`: orange text, links, selected tab, focus ring.
- `ink` `#141414`: top bar and app icon.
- `canvas`, `surface`, `neutral`, `heading`, `body`, `subtext`, `hairline`, `control`: neutral grays.
- `success` green, `warning` yellow, `danger` crimson, `info` blue: status only, always with a text label.
- Dark mode is the `dark` class on `html`, set by the appearance button. Every new color needs both values.
- `paper` colors are for the printable notice only. They stay light in dark mode.
- Type: the system sans, six sizes (`meta`, `label`, `copy`, `section`, `title`, `display`).

## Controls
- Primary: brand fill, 10px radius, 48px high. One per screen, in the lower third on phones.
- Shared pieces live in `src/components/ui`: buttons, picks, fields, badges, the page header and the sheet.
- Secondary: control outline, same radius and height. Emergency: danger outline on danger-soft.

## Motion
- Calm. Sheets enter in 500ms and leave in 300ms. Reduced motion gets a fade.

## Kept on purpose (from the owner's UI rules)
- Staggered list entrance, and the swipeable row of monthly figures.
