# MoneyNest Brand Reference

Use this guide as the source of truth for future logo and visual-brand changes. Do not replace or redraw the approved mark without checking with the user first.

## Approved Logo

- Primary mark: gold rupee coin on a deep-navy face, with three emerald nest ribbons beneath and cradling it.
- No wordmark or extra lettering inside the mark; the rupee symbol is the only character.
- Coin face: navy `#102359`.
- Coin rim: brushed-gold range, approximately `#D9B468` to `#B68938`, with warm highlights.
- Rupee: gold, matching the coin highlights.
- Nest: MoneyNest emerald `#006D39`, with restrained lighter emerald highlights such as `#07804A`.
- Logo background: white. Preserve clear padding around the coin and ribbons; keep the coin and nest centered and visually balanced.
- The approved reference is the leftmost Option 1 concept: a coin held by three sweeping nest arcs.

## Logo Assets

- `money-nest-mark.png` is the approved full-size source artwork used in the app.
- `icon-32.png` is the browser favicon.
- `icon-192.png` and `icon-512.png` are standard PWA icons.
- `icon-maskable.png` is the maskable PWA icon; keep the artwork inside its safe area.
- `apple-touch-icon.png` is the 180×180 Apple home-screen icon.
- When changing the source mark, regenerate all these variants from the same source so color and proportions remain consistent. Keep the service-worker shell list and cache version in sync.

## Logo Placement

- Home/app header badge: 40×40px white rounded square, `12px` radius; keep the mark centered and padded.
- Onboarding brand badge: 40×40px white rounded square.
- Onboarding hero emblem: 80×80px white rounded square.
- Settings About badge: about 38×38px; Device Backup and Export headers: about 36×36px.
- Keep the wordmark separate from the mark. On light surfaces use “Money” in navy `#102359` and “Nest” in emerald; on dark navy use white “Money” and mint “Nest” (`#34D399`).

## Core UI Palette

- Deep navy: `#102359` — major headers, active tabs, primary dark surfaces, and logo coin face.
- Emerald: `#006D39` — positive amounts, income charts, progress bars, price-trend lines, and nest mark.
- Mint highlight: `#34D399` — restrained brand highlights, especially on dark surfaces.
- Gold: `#D9B468` / `#B68938` — coin rim and rupee; use as an accent, not body text.
- Warm white: `#FFFFFF`; warm alabaster: `#F7F6F2`.
- Main text: `#1B2333`; muted text: `#5B6577`; hairline border: `#D5D4CE`.
- Expense red: `#B3361B`; transfer blue: `#2457C5`.
- Save and Export buttons: `#07804A` with white text.

## Icon Guidance

- Prefer simple, legible icons with consistent stroke weight and alignment.
- Use the app’s local Material Symbols font through Google Material Symbols codepoints, or inline SVG paths when a precise icon is needed.
- Avoid relying on Material Symbols ligature words (for example, inserting `cloud_sync` as visible text); missing ligatures can render as raw words or tofu.
- Pair icons with labels where the action may not be obvious. Do not use the logo mark as a generic action icon.

## Implementation Notes

- Keep the logo local and available offline; add any new logo asset to `service-worker.js` `APP_SHELL` and refresh the cache version using `node scripts/bump-version.mjs`.
- Keep PNG icon dimensions and manifest metadata accurate.
- Do not introduce remote font, icon, or image dependencies for the logo or app icons.
